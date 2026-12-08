import React, { useState, useMemo, useEffect } from 'react';
import { ProductCard } from '../components/ProductCard';
import { Product } from '../types/marketplace';
import { ShopSidebarFilter } from '../components/ShopSidebarFilter';
import { ProductToolbarControls } from '../components/ProductToolbarControls';
import { LoadMorePagination } from '../components/LoadMorePagination';
import {
  SellerLevelFilterValue,
} from '../utils/sellerLevelFilter';
import { doesProductMatchLocationFilter } from '../services/locationService';
import { normalizeRawProductToFrontend } from '../utils/productAttributes';
import { Flame, ShoppingBag, Filter, X, ArrowLeft, ChevronDown } from 'lucide-react';

interface TrendingProductsPageProps {
  onAddToCart: (product: Product, quantity?: number) => void;
  onBuyNow: (product: Product, quantity?: number) => void;
  onToggleWishlist: (product: Product) => void;
  wishlistIds: string[];
  onQuickView: (product: Product) => void;
  onNavigatePage: (page: string, urlPath?: string) => void;
  searchQuery: string;
  selectedCategory: string | null;
  onSelectCategory: (cat: string | null) => void;
}

export const TrendingProductsPage: React.FC<TrendingProductsPageProps> = ({
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  wishlistIds,
  onQuickView,
  onNavigatePage,
  searchQuery,
  selectedCategory,
  onSelectCategory,
}) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [sortBy, setSortBy] = useState<'featured' | 'price-low' | 'price-high' | 'rating'>('featured');
  const [priceMin, setPriceMin] = useState<number>(0);
  const [priceMax, setPriceMax] = useState<number>(10000);
  const [selectedBrand, setSelectedBrand] = useState<string>('');
  const [selectedCountry, setSelectedCountry] = useState<string>('');
  const [selectedCity, setSelectedCity] = useState<string>('');
  const [selectedThana, setSelectedThana] = useState<string>('');
  const [minRating, setMinRating] = useState<number | null>(null);
  const [selectedSellerLevel, setSelectedSellerLevel] = useState<SellerLevelFilterValue>('all');
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [pageSize, setPageSize] = useState<number>(16);
  const [visibleCount, setVisibleCount] = useState<number>(16);

  useEffect(() => {
    fetch('/api/products/trending')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.products)) {
          setProducts(data.products.map(normalizeRawProductToFrontend));
        }
      })
      .catch((err) => console.error('Failed to load trending products:', err))
      .finally(() => setIsLoading(false));
  }, []);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    products.forEach((p) => {
      counts[p.category] = (counts[p.category] || 0) + 1;
    });
    return counts;
  }, [products]);

  const filteredProducts = useMemo(() => {
    let result = products.filter((p) => {
      const matchCategory =
        !selectedCategory ||
        p.category === selectedCategory ||
        (selectedCategory === 'Fashion' && p.category.includes('Fashion')) ||
        (selectedCategory === 'Electronics' && p.category.includes('Electronics')) ||
        (selectedCategory === 'Home & Living' && (p.category.includes('Home') || p.category.includes('Living'))) ||
        (selectedCategory === 'Beauty & Health' && (p.category.includes('Beauty') || p.category.includes('Health')));

      const matchPrice = p.price >= priceMin && p.price <= priceMax;

      const matchBrand =
        !selectedBrand ||
        (p.seller?.name && p.seller.name.toLowerCase().includes(selectedBrand.toLowerCase())) ||
        p.title.toLowerCase().includes(selectedBrand.toLowerCase());

      const matchLocation = doesProductMatchLocationFilter(p, selectedCountry, selectedCity, selectedThana);
      const matchRating = minRating === null || (p.rating || 0) >= minRating;
      const matchSearch =
        !searchQuery ||
        p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.category.toLowerCase().includes(searchQuery.toLowerCase());

      return matchCategory && matchPrice && matchBrand && matchLocation && matchRating && matchSearch;
    });

    return result.sort((a, b) => {
      if (sortBy === 'price-low') return a.price - b.price;
      if (sortBy === 'price-high') return b.price - a.price;
      if (sortBy === 'rating') return (b.rating || 0) - (a.rating || 0);
      const scoreA = Number((a as any).trending_score || 0);
      const scoreB = Number((b as any).trending_score || 0);
      return scoreB - scoreA;
    });
  }, [products, selectedCategory, priceMin, priceMax, selectedBrand, selectedCountry, selectedCity, selectedThana, minRating, searchQuery, sortBy]);

  const displayedProducts = filteredProducts.slice(0, visibleCount);

  const handleClearAllFilters = () => {
    onSelectCategory(null);
    setPriceMin(0);
    setPriceMax(10000);
    setSelectedBrand('');
    setSelectedCountry('');
    setSelectedCity('');
    setSelectedThana('');
    setMinRating(null);
    setSelectedSellerLevel('all');
  };

  return (
    <div className="w-full min-h-screen bg-[#F8FAFA] pb-16">
      {/* Page Header */}
      <div className="bg-white border-b border-slate-200 py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1720px] mx-auto">
          <button
            type="button"
            onClick={() => onNavigatePage('home', '/')}
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-[#008080] mb-4 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </button>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-teal-50 text-[#008080] flex items-center justify-center shadow-xs">
                <Flame className="w-6 h-6 text-[#008080]" />
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#008080]">
                  7-Day Weighted Activity Score
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight font-display">
                  Trending Products
                </h1>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsMobileDrawerOpen(true)}
              className="lg:hidden inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-extrabold text-slate-700 shadow-xs"
            >
              <Filter className="w-4 h-4 text-[#008080]" />
              <span>Filters ({filteredProducts.length})</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <div className="flex flex-col lg:flex-row gap-8 items-start">
          {/* Desktop Sidebar Filter */}
          <div className="hidden lg:block w-72 shrink-0 sticky top-24">
            <ShopSidebarFilter
              pageKey="shop"
              selectedCategory={selectedCategory}
              onSelectCategory={onSelectCategory}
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
              totalProductsCount={filteredProducts.length}
            />
          </div>

          {/* Main Content Area */}
          <div className="flex-1 w-full">
            {/* Toolbar */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-xs font-bold text-slate-600">
                Showing <span className="text-[#008080]">{displayedProducts.length}</span> of <span className="text-slate-900">{filteredProducts.length}</span> trending products
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400 font-medium">Sort by:</span>
                  <div className="relative">
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as any)}
                      className="appearance-none pl-3 pr-8 py-1.5 sm:py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:border-[#008080] cursor-pointer text-xs"
                    >
                      <option value="featured">Featured Picks</option>
                      <option value="price-low">Price: Low to High</option>
                      <option value="price-high">Price: High to Low</option>
                      <option value="rating">Highest Rated</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <ProductToolbarControls
                  viewMode={viewMode}
                  onViewModeChange={setViewMode}
                  pageSize={pageSize}
                  onPageSizeChange={(sz) => {
                    setPageSize(sz);
                    setVisibleCount(sz);
                  }}
                />
              </div>
            </div>

            {isLoading ? (
              <div className="py-20 text-center">
                <div className="inline-block w-8 h-8 border-4 border-[#008080] border-t-transparent rounded-full animate-spin"></div>
                <p className="text-xs text-slate-500 mt-3 font-medium">Loading trending products...</p>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center flex flex-col items-center justify-center mt-4">
                <ShoppingBag className="w-12 h-12 text-slate-300 mb-3" />
                <h3 className="text-base font-bold text-slate-800">No trending products found</h3>
                <p className="text-xs text-slate-400 mt-1 max-w-sm">
                  Try clearing your filters or check back as activity rolls in.
                </p>
                <button
                  type="button"
                  onClick={handleClearAllFilters}
                  className="mt-4 px-5 py-2.5 text-xs font-extrabold text-white bg-[#008080] hover:bg-[#006666] rounded-xl transition-colors cursor-pointer"
                >
                  Clear All Filters
                </button>
              </div>
            ) : (
              <>
                <div className={viewMode === 'grid' ? "grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 mt-6" : "flex flex-col gap-4 mt-6"}>
                  {displayedProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onAddToCart={onAddToCart}
                      onBuyNow={onBuyNow}
                      onToggleWishlist={onToggleWishlist}
                      isWishlisted={wishlistIds.includes(product.id)}
                      onQuickView={onQuickView}
                      layout={viewMode}
                    />
                  ))}
                </div>

                <LoadMorePagination
                  visibleCount={visibleCount}
                  totalCount={filteredProducts.length}
                  pageSize={pageSize}
                  onLoadMore={() => setVisibleCount((prev) => prev + pageSize)}
                />
              </>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {isMobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div onClick={() => setIsMobileDrawerOpen(false)} className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs" />
          <div className="relative w-[85vw] max-w-xs h-full bg-[#F8FAFA] shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-200">
            <div className="p-4 bg-white border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-[#008080]" />
                <h2 className="font-extrabold text-sm text-slate-900">Filter Trending</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
              <ShopSidebarFilter
                pageKey="shop"
                selectedCategory={selectedCategory}
                onSelectCategory={onSelectCategory}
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
                totalProductsCount={filteredProducts.length}
              />
            </div>
            <div className="p-3 bg-white border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                className="w-full py-2.5 px-4 bg-[#008080] text-white text-xs font-extrabold rounded-xl text-center cursor-pointer"
              >
                Show {filteredProducts.length} Results
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
