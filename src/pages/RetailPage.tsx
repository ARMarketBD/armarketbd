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
import { doesProductMatchLocationFilter } from '../services/locationService';
import {
  ShoppingBag,
  Filter,
  X
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '../components/ui/sheet';

interface RetailPageProps {
  products: Product[];
  onAddToCart: (product: Product, quantity?: number) => void;
  onBuyNow: (product: Product, quantity?: number) => void;
  onToggleWishlist: (product: Product) => void;
  wishlistIds: string[];
  onQuickView: (product: Product) => void;
  searchQuery: string;
}

export const RetailPage: React.FC<RetailPageProps> = ({
  products,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  wishlistIds,
  onQuickView,
  searchQuery,
}) => {
  // Filter States matching Sidebar Widget (Categories, Price, Brands, Country, Rating)
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [priceMin, setPriceMin] = useState<number>(0);
  const [priceMax, setPriceMax] = useState<number>(10000);
  const [selectedBrand, setSelectedBrand] = useState<string>('');
  const [selectedCountry, setSelectedCountry] = useState<string>('');
  const [selectedCity, setSelectedCity] = useState<string>('');
  const [selectedThana, setSelectedThana] = useState<string>('');
  const [minRating, setMinRating] = useState<number | null>(null);
  const [selectedSellerLevel, setSelectedSellerLevel] = useState<SellerLevelFilterValue>('all');
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);

  // View Mode & Pagination States
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [pageSize, setPageSize] = useState<number>(16);
  const [visibleCount, setVisibleCount] = useState<number>(16);

  // Dynamic Category Counts for Retail products
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    const allRetail = products.filter((p) => p.segment === 'retail');
    allRetail.forEach((p) => {
      counts[p.category] = (counts[p.category] || 0) + 1;
      if (p.category.includes('Fashion')) counts['Fashion'] = (counts['Fashion'] || 0) + 1;
      if (p.category.includes('Electronics')) counts['Electronics'] = (counts['Electronics'] || 0) + 1;
      if (p.category.includes('Home')) counts['Home & Living'] = (counts['Home & Living'] || 0) + 1;
      if (p.category.includes('Beauty')) counts['Beauty & Health'] = (counts['Beauty & Health'] || 0) + 1;
    });
    return counts;
  }, [products]);

  // Comprehensive multi-criteria filtering for Retail products
  const retailProducts = useMemo(() => {
    let list = products.filter((p) => p.segment === 'retail');

    // 1. Category match (exact or screenshot shorthand)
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

    // 4 & 5. Supplier Location / Country, District & optional Thana filter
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

    // 8. Search query filter
    if (searchQuery) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (p.brand && p.brand.toLowerCase().includes(searchQuery.toLowerCase())) ||
          p.seller.name.toLowerCase().includes(searchQuery.toLowerCase())
      );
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
    searchQuery,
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
    return count;
  }, [selectedCategory, priceMin, priceMax, selectedBrand, selectedCountry, selectedCity, selectedThana, minRating, selectedSellerLevel]);

  // Reset pagination when any filter, search, or pageSize changes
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
    searchQuery,
    pageSize,
  ]);

  // Sliced paginated products based on visible count
  const displayedProducts = useMemo(() => {
    return retailProducts.slice(0, visibleCount);
  }, [retailProducts, visibleCount]);

  return (
    <div className="py-6 sm:py-8 bg-muted/40 min-h-[calc(100vh-200px)]">
      <div className="max-w-[1720px] mx-auto px-3 sm:px-4 lg:px-4">
        {/* Breadcrumb & Clean Page Heading */}
        <div className="mb-4 sm:mb-6">
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
            <span>Home</span>
            <span>/</span>
            <span className="text-primary font-semibold">Retail Store</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground font-display tracking-tight">
            Explore All Retail Products
          </h1>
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
              pageKey="retail"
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
              totalProductsCount={retailProducts.length}
              hideVendorType={true}
            />
          </aside>

          {/* MAIN CATALOG CONTENT AREA */}
          <div className="lg:col-span-9 space-y-5">
            {/* Top Toolbar: Mobile Filters Button, Show Limit Selector & Grid/List View Toggle */}
            <div className="bg-card rounded-xl border border-border p-3 sm:p-3.5 flex items-center justify-between gap-3 text-xs shadow-2xs">
              {/* Mobile Filter Button (visible only on small/medium screens) */}
              <Button
                type="button"
                onClick={() => setIsMobileDrawerOpen(true)}
                variant="outline" className="lg:hidden"
              >
                <Filter data-icon="inline-start" />
                <span>Filters</span>
                {activeFiltersCount > 0 && (
                  <span className="w-4.5 h-4.5 rounded-full bg-primary text-primary-foreground text-[10px] flex items-center justify-center font-bold">
                    {activeFiltersCount}
                  </span>
                )}
              </Button>

              {/* Right Controls: Show Limit Selector & Grid/List View Toggle */}
              <div className="flex items-center gap-2.5 sm:gap-3 ml-auto">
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

            {/* Active Filter Chips */}
            {activeFiltersCount > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                  Active Filters:
                </span>
                {selectedCategory && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-primary/8 border border-primary/30 text-primary">
                    <span>Category: {selectedCategory}</span>
                    <Button
                      type="button"
                      onClick={() => setSelectedCategory(null)}
                      variant="ghost" size="icon"
                    >
                      <X />
                    </Button>
                  </span>
                )}
                {(priceMin > 0 || priceMax < 10000) && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-primary/8 border border-primary/30 text-primary">
                    <span>Price: ${priceMin} – ${priceMax}</span>
                    <Button
                      type="button"
                      onClick={() => {
                        setPriceMin(0);
                        setPriceMax(10000);
                      }}
                      variant="ghost" size="icon"
                    >
                      <X />
                    </Button>
                  </span>
                )}
                {selectedBrand && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-primary/8 border border-primary/30 text-primary">
                    <span>Brand: {selectedBrand}</span>
                    <Button
                      type="button"
                      onClick={() => setSelectedBrand('')}
                      variant="ghost" size="icon"
                    >
                      <X />
                    </Button>
                  </span>
                )}
                {selectedCountry && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-primary/8 border border-primary/30 text-primary">
                    <span>Country: {selectedCountry}</span>
                    <Button
                      type="button"
                      onClick={() => {
                        setSelectedCountry('');
                        setSelectedCity('');
                        setSelectedThana('');
                      }}
                      variant="ghost" size="icon"
                    >
                      <X />
                    </Button>
                  </span>
                )}
                {selectedCity && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-primary/8 border border-primary/30 text-primary">
                    <span>District: {selectedCity}</span>
                    <Button
                      type="button"
                      onClick={() => {
                        setSelectedCity('');
                        setSelectedThana('');
                      }}
                      variant="ghost" size="icon"
                    >
                      <X />
                    </Button>
                  </span>
                )}
                {selectedThana && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-primary/8 border border-primary/30 text-primary">
                    <span>Thana: {selectedThana}</span>
                    <Button
                      type="button"
                      onClick={() => setSelectedThana('')}
                      variant="ghost" size="icon"
                    >
                      <X />
                    </Button>
                  </span>
                )}
                {minRating !== null && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-primary/8 border border-primary/30 text-primary">
                    <span>Rating: {minRating}★ & Up</span>
                    <Button
                      type="button"
                      onClick={() => setMinRating(null)}
                      variant="ghost" size="icon"
                    >
                      <X />
                    </Button>
                  </span>
                )}
                {selectedSellerLevel !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-primary/8 border border-primary/30 text-primary">
                    <span>Seller Level: {formatSellerLevelDisplayName(selectedSellerLevel)}</span>
                    <Button
                      type="button"
                      onClick={() => setSelectedSellerLevel('all')}
                      variant="ghost" size="icon"
                    >
                      <X />
                    </Button>
                  </span>
                )}
              </div>
            )}

            {/* Retail Products Grid / List */}
            {retailProducts.length === 0 ? (
              <div className="bg-card rounded-2xl border border-border p-12 text-center flex flex-col items-center justify-center">
                <ShoppingBag className="w-12 h-12 text-muted-foreground mb-3" />
                <h3 className="text-base font-bold text-foreground">No retail products match your filters</h3>
                <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                  Try clearing some filter criteria or adjusting your price range to see available products.
                </p>
                <Button
                  type="button"
                  onClick={handleClearAllFilters}
                  size="lg" className="mt-4"
                >
                  Clear All Filters
                </Button>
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
                  totalCount={retailProducts.length}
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
        <Sheet open onOpenChange={(open) => !open && setIsMobileDrawerOpen(false)}>
          <SheetContent
            side="left"
            showCloseButton={false}
            aria-describedby={undefined}
            className="p-0 data-[side=left]:w-[85vw] data-[side=left]:sm:max-w-xs bg-muted gap-0 overflow-y-auto lg:hidden"
          >
            {/* Drawer Header */}
            <div className="p-4 bg-card border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-primary" />
                <SheetTitle className="font-extrabold text-sm text-foreground font-display">
                  Filter Retail Items
                </SheetTitle>
              </div>
              <Button
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                variant="secondary" size="icon"
              >
                <X />
              </Button>
            </div>

            {/* Scrollable Filter Cards */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-3.5 custom-scrollbar">
              <ShopSidebarFilter
                pageKey="retail"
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
                totalProductsCount={retailProducts.length}
                hideVendorType={true}
              />
            </div>

            {/* Drawer Footer */}
            <div className="p-3.5 bg-card border-t border-border">
              <Button
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                size="lg" className="w-full"
              >
                Show {retailProducts.length} Results
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
};
