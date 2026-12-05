import React, { useState, useMemo, useEffect } from 'react';
import { ProductCard } from '../components/ProductCard';
import { Product } from '../types/marketplace';
import { ShopSidebarFilter } from '../components/ShopSidebarFilter';
import { ProductToolbarControls } from '../components/ProductToolbarControls';
import { LoadMorePagination } from '../components/LoadMorePagination';
import {
  SellerLevelFilterValue,
  resolveProductSellerLevel,
  matchesSellerLevelFilter,
  formatSellerLevelDisplayName,
} from '../utils/sellerLevelFilter';
import {
  usePublicLocations,
  doesProductMatchLocationFilter,
} from '../services/locationService';
import {
  Globe,
  Plane,
  ShieldCheck,
  ChevronDown,
  CheckCircle2,
  MapPin,
  Clock,
  Filter,
  X,
  RotateCcw,
  ShoppingBag
} from 'lucide-react';

interface ImportPageProps {
  products: Product[];
  onAddToCart: (product: Product, quantity?: number) => void;
  onBuyNow: (product: Product, quantity?: number) => void;
  onToggleWishlist: (product: Product) => void;
  wishlistIds: string[];
  onQuickView: (product: Product) => void;
  searchQuery: string;
}

export const ImportPage: React.FC<ImportPageProps> = ({
  products,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  wishlistIds,
  onQuickView,
  searchQuery,
}) => {
  // Sidebar Filter States (Categories, Price, Brands, Country, Rating)
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [priceMin, setPriceMin] = useState<number>(0);
  const [priceMax, setPriceMax] = useState<number>(10000);
  const [selectedBrand, setSelectedBrand] = useState<string>('');
  const { locations } = usePublicLocations();
  const showCountryQuickPills = locations.displaySettings?.import?.show_country !== false;
  const [selectedCountry, setSelectedCountry] = useState<string>('');
  const [selectedCity, setSelectedCity] = useState<string>('');
  const [selectedThana, setSelectedThana] = useState<string>('');
  const [minRating, setMinRating] = useState<number | null>(null);
  const [selectedSellerLevel, setSelectedSellerLevel] = useState<SellerLevelFilterValue>('all');
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);
  const [moqRange, setMoqRange] = useState<string>('all');

  // Sorting & View Mode States
  const [sortBy, setSortBy] = useState<'featured' | 'price-low' | 'price-high' | 'rating'>('featured');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [pageSize, setPageSize] = useState<number>(16);
  const [visibleCount, setVisibleCount] = useState<number>(16);

  // Dynamic Category Counts for Import products
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    const allImport = products.filter((p) => p.segment === 'import');
    allImport.forEach((p) => {
      counts[p.category] = (counts[p.category] || 0) + 1;
      if (p.category.includes('Fashion')) counts['Fashion'] = (counts['Fashion'] || 0) + 1;
      if (p.category.includes('Electronics')) counts['Electronics'] = (counts['Electronics'] || 0) + 1;
      if (p.category.includes('Home')) counts['Home & Living'] = (counts['Home & Living'] || 0) + 1;
      if (p.category.includes('Beauty')) counts['Beauty & Health'] = (counts['Beauty & Health'] || 0) + 1;
    });
    return counts;
  }, [products]);

  // Comprehensive multi-criteria filtering for Import products
  const importProducts = useMemo(() => {
    let list = products.filter((p) => p.segment === 'import');

    // 1. Category match (exact or shorthand)
    if (selectedCategory) {
      list = list.filter((p) =>
        p.category === selectedCategory ||
        (selectedCategory === 'Fashion' && p.category.includes('Fashion')) ||
        (selectedCategory === 'Electronics' && p.category.includes('Electronics')) ||
        (selectedCategory === 'Home & Living' && (p.category.includes('Home') || p.category.includes('Living'))) ||
        (selectedCategory === 'Beauty & Health' && (p.category.includes('Beauty') || p.category.includes('Health')))
      );
    }

    // 2. Price Range filter
    list = list.filter((p) => p.price >= priceMin && p.price <= priceMax);

    // 3. Brand filter
    if (selectedBrand) {
      list = list.filter((p) =>
        (p.seller?.name && p.seller.name.toLowerCase().includes(selectedBrand.toLowerCase())) ||
        p.title.toLowerCase().includes(selectedBrand.toLowerCase()) ||
        (p.description && p.description.toLowerCase().includes(selectedBrand.toLowerCase()))
      );
    }

    // 4 & 5. Country, District & optional Thana Supplier Location filter
    if (selectedCountry || selectedCity || selectedThana) {
      list = list.filter((p) =>
        doesProductMatchLocationFilter(p, selectedCountry, selectedCity, selectedThana)
      );
    }

    // 6. Rating filter
    if (minRating !== null) {
      list = list.filter((p) => (p.rating || 0) >= minRating);
    }

    // 7. Seller Level filter (Bronze, Silver, Gold)
    if (selectedSellerLevel !== 'all') {
      list = list.filter((p) =>
        matchesSellerLevelFilter(resolveProductSellerLevel(p), selectedSellerLevel)
      );
    }

    // 7. MOQ Range filter
    if (moqRange === 'low') {
      list = list.filter((p) => (p.moq || 50) <= 50);
    } else if (moqRange === 'medium') {
      list = list.filter((p) => (p.moq || 50) > 50 && (p.moq || 50) <= 150);
    } else if (moqRange === 'high') {
      list = list.filter((p) => (p.moq || 50) > 150);
    }

    // 8. In stock filter
    if (inStockOnly) {
      list = list.filter((p) => p.inStock);
    }

    // 9. Search query filter
    if (searchQuery) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (p.originCountry && p.originCountry.toLowerCase().includes(searchQuery.toLowerCase())) ||
          p.seller.name.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    // 10. Sorting
    if (sortBy === 'price-low') {
      list.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price-high') {
      list.sort((a, b) => b.price - a.price);
    } else if (sortBy === 'rating') {
      list.sort((a, b) => b.rating - a.rating);
    }

    return list;
  }, [
    products,
    selectedCategory,
    priceMin,
    priceMax,
    selectedBrand,
    selectedCountry,
    selectedCity,
    selectedThana,
    minRating,
    selectedSellerLevel,
    moqRange,
    inStockOnly,
    searchQuery,
    sortBy,
  ]);

  // Clear all filters handler
  const handleClearAllFilters = () => {
    setSelectedCategory(null);
    setPriceMin(0);
    setPriceMax(10000);
    setSelectedBrand('');
    setSelectedCountry('');
    setSelectedCity('');
    setSelectedThana('');
    setMinRating(null);
    setSelectedSellerLevel('all');
    setMoqRange('all');
    setInStockOnly(false);
  };

  // Active filters count for badges
  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (selectedCategory) count++;
    if (priceMin > 0 || priceMax < 10000) count++;
    if (selectedBrand) count++;
    if (selectedCountry) count++;
    if (selectedCity) count++;
    if (selectedThana) count++;
    if (minRating !== null) count++;
    if (selectedSellerLevel !== 'all') count++;
    if (moqRange !== 'all') count++;
    if (inStockOnly) count++;
    return count;
  }, [selectedCategory, priceMin, priceMax, selectedBrand, selectedCountry, selectedCity, selectedThana, minRating, selectedSellerLevel, moqRange, inStockOnly]);

  // Reset pagination when any filter or setting changes
  useEffect(() => {
    setVisibleCount(pageSize);
  }, [
    selectedCategory,
    priceMin,
    priceMax,
    selectedBrand,
    selectedCountry,
    selectedCity,
    selectedThana,
    minRating,
    selectedSellerLevel,
    moqRange,
    inStockOnly,
    searchQuery,
    sortBy,
    pageSize,
  ]);

  // Sliced paginated products based on visible count
  const displayedProducts = useMemo(() => {
    return importProducts.slice(0, visibleCount);
  }, [importProducts, visibleCount]);

  // Unique list of active origin countries for quick pills (synced with Central Location DB)
  const originCountries = useMemo(() => {
    const activeNames = new Set(locations.countries.map((c) => c.name.toLowerCase()));
    const allImports = products.filter((p) => p.segment === 'import');
    const countries = allImports
      .map((p) => p.originCountry)
      .filter((c): c is string => Boolean(c))
      .filter((c) => activeNames.size === 0 || activeNames.has(c.toLowerCase()));
    return Array.from(new Set(countries));
  }, [products, locations.countries]);

  return (
    <div className="py-6 sm:py-8 bg-[#F8FAFA] min-h-[calc(100vh-200px)]">
      <div className="max-w-[1720px] mx-auto px-3 sm:px-4 lg:px-4">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-slate-400 mb-2">
          <span>Home</span>
          <span>/</span>
          <span className="text-[#008080] font-semibold">Direct Imports (import.html)</span>
        </div>

        {/* Hero Banner for Import Page */}
        <div className="bg-gradient-to-r from-teal-950 via-slate-900 to-[#008080] rounded-3xl p-6 sm:p-10 text-white shadow-lg mb-8 relative overflow-hidden">
          <div className="relative z-10 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-500/20 text-teal-300 text-xs font-bold uppercase tracking-wider mb-3 border border-teal-400/30">
              <Globe className="w-3.5 h-3.5" />
              <span>Global Import Division · Bonded Customs Cleared</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold font-display tracking-tight text-white leading-tight">
              Cross-Border Direct Foreign Imports
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-slate-200 leading-relaxed">
              Procure certified authentic goods directly imported from China, Switzerland, Germany, Japan, South Korea, and Italy. Pre-cleared import tariffs, authentic certificates, and rapid air express shipping to your door.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-4 text-xs">
              <div className="flex items-center gap-1.5 text-teal-300">
                <Plane className="w-4 h-4" />
                <span>Express Air Transit (3–7 Days)</span>
              </div>
              <div className="flex items-center gap-1.5 text-teal-300">
                <ShieldCheck className="w-4 h-4" />
                <span>Customs & Tariff Pre-Paid</span>
              </div>
              <div className="flex items-center gap-1.5 text-teal-300">
                <CheckCircle2 className="w-4 h-4" />
                <span>100% Genuine Origin Authenticated</span>
              </div>
            </div>
          </div>

          <div className="absolute right-0 bottom-0 top-0 w-1/3 bg-teal-500/10 blur-3xl rounded-full pointer-events-none" />
        </div>

        {/* ========================================================================= */}
        {/* TWO-COLUMN LAYOUT: SIDEBAR ON LEFT (3 Cols) + PRODUCT CATALOG ON RIGHT (9 Cols) */}
        {/* ========================================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* DESKTOP SIDEBAR FILTER (Sticky with Independent Scrolling) */}
          <aside
            className="hidden lg:block lg:col-span-3 sticky top-[144px] max-h-[calc(100vh-160px)] overflow-y-auto overscroll-contain pr-1.5 custom-scrollbar shrink-0 select-none"
            style={{
              position: 'sticky',
              top: '144px',
              maxHeight: 'calc(100vh - 160px)',
            }}
          >
            <ShopSidebarFilter
              pageKey="import"
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              priceMin={priceMin}
              priceMax={priceMax}
              onApplyPriceFilter={(min, max) => {
                setPriceMin(min);
                setPriceMax(max);
              }}
              selectedBrand={selectedBrand}
              onSelectBrand={setSelectedBrand}
              selectedCountry={selectedCountry}
              onSelectCountry={setSelectedCountry}
              selectedCity={selectedCity}
              onSelectCity={setSelectedCity}
              selectedThana={selectedThana}
              onSelectThana={setSelectedThana}
              minRating={minRating}
              onSelectRating={setMinRating}
              selectedSellerLevel={selectedSellerLevel}
              onSelectSellerLevel={setSelectedSellerLevel}
              onClearAllFilters={handleClearAllFilters}
              categoryCounts={categoryCounts}
              totalProductsCount={importProducts.length}
              hideVendorType={true}
            />
          </aside>

          {/* MAIN CATALOG CONTENT AREA */}
          <div className="lg:col-span-9 space-y-5">
            {/* Top Toolbar: Mobile Filter Trigger, Origin pills, Sort, Show Limit, Grid/List */}
            <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-2xs">
              <div className="flex flex-wrap items-center gap-2">
                {/* Mobile Filter Button */}
                <button
                  type="button"
                  onClick={() => setIsMobileDrawerOpen(true)}
                  className="lg:hidden inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-teal-50 border border-teal-200 text-[#008080] font-bold cursor-pointer hover:bg-teal-100 transition-colors"
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span>Filters</span>
                  {activeFiltersCount > 0 && (
                    <span className="w-4.5 h-4.5 rounded-full bg-[#008080] text-white text-[10px] flex items-center justify-center font-bold">
                      {activeFiltersCount}
                    </span>
                  )}
                </button>

                {/* In stock toggle */}
                <label className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-100 text-slate-700 select-none">
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="rounded text-[#008080] focus:ring-[#008080] h-3.5 w-3.5"
                  />
                  <span>In Stock Only</span>
                </label>

                {/* Reset button if active filters exist */}
                {activeFiltersCount > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllFilters}
                    className="flex items-center gap-1 px-3 py-2 text-[#008080] hover:text-[#006666] font-semibold hover:bg-teal-50 rounded-lg transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset All ({activeFiltersCount})</span>
                  </button>
                )}
              </div>

              {/* Right Controls: MOQ + Sort By + Show Limit + Grid/List View Toggle */}
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 ml-auto">
                {/* MOQ Dropdown Filter */}
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="text-slate-400 font-medium hidden sm:inline">MOQ:</span>
                  <div className="relative">
                    <select
                      value={moqRange}
                      onChange={(e) => setMoqRange(e.target.value)}
                      className="appearance-none pl-3 pr-8 py-1.5 sm:py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:border-[#008080] cursor-pointer text-xs"
                    >
                      <option value="all">All MOQs</option>
                      <option value="low">MOQ ≤ 50 pcs</option>
                      <option value="medium">MOQ 51–150 pcs</option>
                      <option value="high">MOQ &gt; 150 pcs</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Sort Dropdown */}
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="text-slate-400 font-medium hidden sm:inline">Sort:</span>
                  <div className="relative">
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as any)}
                      className="appearance-none pl-3 pr-8 py-1.5 sm:py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:border-[#008080] cursor-pointer text-xs"
                    >
                      <option value="featured">Featured Picks</option>
                      <option value="price-low">Price: Low to High</option>
                      <option value="price-high">Price: High to Low</option>
                      <option value="rating">Top Rated</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Show Limit Selector & Grid/List View Switcher */}
                <ProductToolbarControls
                  viewMode={viewMode}
                  onViewModeChange={setViewMode}
                  pageSize={pageSize}
                  onPageSizeChange={(newSize) => {
                    setPageSize(newSize);
                    setVisibleCount(newSize);
                  }}
                />
              </div>
            </div>

            {/* Quick Origin Country Selection Row */}
            {showCountryQuickPills && originCountries.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 py-1">
                <span className="text-slate-400 font-semibold text-xs flex items-center gap-1 mr-1">
                  <MapPin className="w-3.5 h-3.5 text-[#008080]" />
                  Popular Origins:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCountry('');
                    setSelectedCity('');
                    setSelectedThana('');
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    !selectedCountry
                      ? 'bg-[#008080] text-white shadow-2xs'
                      : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200/80'
                  }`}
                >
                  All Countries
                </button>
                {originCountries.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setSelectedCountry(selectedCountry === c ? '' : c);
                      setSelectedCity('');
                      setSelectedThana('');
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      selectedCountry.toLowerCase() === c.toLowerCase()
                        ? 'bg-[#008080] text-white shadow-2xs'
                        : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200/80'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}

            {/* Active Filter Chips */}
            {activeFiltersCount > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Active Filters:
                </span>
                {selectedCategory && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-teal-50 border border-teal-200 text-[#008080]">
                    <span>Category: {selectedCategory}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedCategory(null)}
                      className="hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {(priceMin > 0 || priceMax < 10000) && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-teal-50 border border-teal-200 text-[#008080]">
                    <span>Price: ${priceMin} – ${priceMax}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setPriceMin(0);
                        setPriceMax(10000);
                      }}
                      className="hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {selectedBrand && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-teal-50 border border-teal-200 text-[#008080]">
                    <span>Brand: {selectedBrand}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedBrand('')}
                      className="hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {selectedCountry && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-teal-50 border border-teal-200 text-[#008080]">
                    <span>Origin: {selectedCountry}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCountry('');
                        setSelectedCity('');
                        setSelectedThana('');
                      }}
                      className="hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {selectedCity && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-teal-50 border border-teal-200 text-[#008080]">
                    <span>District: {selectedCity}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCity('');
                        setSelectedThana('');
                      }}
                      className="hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {selectedThana && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-teal-50 border border-teal-200 text-[#008080]">
                    <span>Thana: {selectedThana}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedThana('')}
                      className="hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {minRating !== null && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-teal-50 border border-teal-200 text-[#008080]">
                    <span>Rating: {minRating}★ & Up</span>
                    <button
                      type="button"
                      onClick={() => setMinRating(null)}
                      className="hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {selectedSellerLevel !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-teal-50 border border-teal-200 text-[#008080]">
                    <span>Seller Level: {formatSellerLevelDisplayName(selectedSellerLevel)}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedSellerLevel('all')}
                      className="hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {moqRange !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-teal-50 border border-teal-200 text-[#008080]">
                    <span>
                      MOQ:{' '}
                      {moqRange === 'low'
                        ? '≤ 50 pcs'
                        : moqRange === 'medium'
                        ? '51–150 pcs'
                        : '> 150 pcs'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setMoqRange('all')}
                      className="hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </div>
            )}

            {/* Import Products Grid / List */}
            {importProducts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center flex flex-col items-center justify-center">
                <Globe className="w-12 h-12 text-slate-300 mb-3" />
                <h3 className="text-base font-bold text-slate-800">No imported goods match filters</h3>
                <p className="text-xs text-slate-400 mt-1 max-w-sm">
                  Try adjusting your country of origin, price range, or category filter to find products.
                </p>
                <button
                  type="button"
                  onClick={handleClearAllFilters}
                  className="mt-4 px-5 py-2.5 text-xs font-extrabold text-white bg-[#008080] hover:bg-[#006666] rounded-xl cursor-pointer transition-colors"
                >
                  Clear All Filters
                </button>
              </div>
            ) : (
              <>
                {viewMode === 'grid' ? (
                  <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-3 gap-2.5 sm:gap-4 lg:gap-5">
                    {displayedProducts.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        onAddToCart={onAddToCart}
                        onBuyNow={onBuyNow}
                        onToggleWishlist={onToggleWishlist}
                        isWishlisted={wishlistIds.includes(product.id)}
                        onQuickView={onQuickView}
                        layout="grid"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col gap-4">
                    {displayedProducts.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        onAddToCart={onAddToCart}
                        onBuyNow={onBuyNow}
                        onToggleWishlist={onToggleWishlist}
                        isWishlisted={wishlistIds.includes(product.id)}
                        onQuickView={onQuickView}
                        layout="list"
                      />
                    ))}
                  </div>
                )}

                {/* Load More Pagination */}
                <LoadMorePagination
                  visibleCount={visibleCount}
                  totalCount={importProducts.length}
                  pageSize={pageSize}
                  onLoadMore={() => setVisibleCount((prev) => prev + pageSize)}
                />
              </>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MOBILE RESPONSIVE FILTER DRAWER (SLIDE-OVER)                              */}
      {/* ========================================================================= */}
      {isMobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          {/* Backdrop */}
          <div
            onClick={() => setIsMobileDrawerOpen(false)}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
          />

          {/* Drawer Content */}
          <div className="relative w-[85vw] max-w-xs h-full bg-[#F8FAFA] shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-200">
            {/* Drawer Header */}
            <div className="p-4 bg-white border-b border-slate-200/90 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-[#008080]" />
                <h2 className="font-extrabold text-sm text-slate-900 font-display">
                  Filter Imported Goods
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Filter Cards */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-3.5 custom-scrollbar">
              <ShopSidebarFilter
                pageKey="import"
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                priceMin={priceMin}
                priceMax={priceMax}
                onApplyPriceFilter={(min, max) => {
                  setPriceMin(min);
                  setPriceMax(max);
                }}
                selectedBrand={selectedBrand}
                onSelectBrand={setSelectedBrand}
                selectedCountry={selectedCountry}
                onSelectCountry={setSelectedCountry}
                selectedCity={selectedCity}
                onSelectCity={setSelectedCity}
                selectedThana={selectedThana}
                onSelectThana={setSelectedThana}
                minRating={minRating}
                onSelectRating={setMinRating}
                selectedSellerLevel={selectedSellerLevel}
                onSelectSellerLevel={setSelectedSellerLevel}
                onClearAllFilters={handleClearAllFilters}
                categoryCounts={categoryCounts}
                totalProductsCount={importProducts.length}
                hideVendorType={true}
              />
            </div>

            {/* Drawer Footer */}
            <div className="p-3.5 bg-white border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                className="w-full py-2.5 px-4 bg-[#008080] hover:bg-[#006666] text-white text-xs font-extrabold rounded-xl shadow-sm text-center cursor-pointer"
              >
                Show {importProducts.length} Results
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
