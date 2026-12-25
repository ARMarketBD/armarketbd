import React, { useState, useMemo, useEffect } from 'react';
import { ProductCard } from '../components/ProductCard';
import { Product, ProductSegment } from '../types/marketplace';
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
  X,
  Filter
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '../components/ui/sheet';

interface ShopPageProps {
  products: Product[];
  onAddToCart: (product: Product, quantity?: number) => void;
  onBuyNow: (product: Product, quantity?: number) => void;
  onToggleWishlist: (product: Product) => void;
  wishlistIds: string[];
  onQuickView: (product: Product) => void;
  searchQuery: string;
  selectedCategory: string | null;
  onSelectCategory: (cat: string | null) => void;
  selectedBrand?: string;
  onSelectBrand?: (brand: string) => void;
  initialSegment?: 'all' | ProductSegment;
}

export const ShopPage: React.FC<ShopPageProps> = ({
  products,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  wishlistIds,
  onQuickView,
  searchQuery,
  selectedCategory,
  onSelectCategory,
  selectedBrand: selectedBrandProp,
  onSelectBrand: onSelectBrandProp,
  initialSegment = 'all',
}) => {
  const [activeSegment, setActiveSegment] = useState<'all' | ProductSegment>(initialSegment);

  // Sidebar Filter States
  const [priceMin, setPriceMin] = useState<number>(0);
  const [priceMax, setPriceMax] = useState<number>(10000);
  const [localSelectedBrand, setLocalSelectedBrand] = useState<string>('');
  const selectedBrand = selectedBrandProp !== undefined ? selectedBrandProp : localSelectedBrand;
  const setSelectedBrand = onSelectBrandProp || setLocalSelectedBrand;
  const [selectedCountry, setSelectedCountry] = useState<string>('');
  const [selectedCity, setSelectedCity] = useState<string>('');
  const [selectedThana, setSelectedThana] = useState<string>('');
  const [minRating, setMinRating] = useState<number | null>(null);
  const [selectedSellerLevel, setSelectedSellerLevel] = useState<SellerLevelFilterValue>('all');
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);

  // View Mode & Pagination States (Show: X limit selector and Load More)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [pageSize, setPageSize] = useState<number>(16);
  const [visibleCount, setVisibleCount] = useState<number>(16);

  // Extract unique categories for filter
  const categories = useMemo(() => {
    return Array.from(new Set(products.map((p) => p.category)));
  }, [products]);

  // Compute dynamic category counts matching both exact and shorthand names
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    products.forEach((p) => {
      counts[p.category] = (counts[p.category] || 0) + 1;
      if (p.category.includes('Fashion')) counts['Fashion'] = (counts['Fashion'] || 0) + 1;
      if (p.category.includes('Electronics')) counts['Electronics'] = (counts['Electronics'] || 0) + 1;
      if (p.category.includes('Home')) counts['Home & Living'] = (counts['Home & Living'] || 0) + 1;
      if (p.category.includes('Beauty')) counts['Beauty & Health'] = (counts['Beauty & Health'] || 0) + 1;
    });
    return counts;
  }, [products]);

  // Comprehensive multi-criteria filtering
  const filteredProducts = useMemo(() => {
    let result = products.filter((p) => {
      // 1. Vendor type / segment
      const matchSegment = activeSegment === 'all' || p.segment === activeSegment;

      // 2. Category match (exact or screenshot shorthand)
      const matchCategory =
        !selectedCategory ||
        p.category === selectedCategory ||
        (selectedCategory === 'Fashion' && p.category.includes('Fashion')) ||
        (selectedCategory === 'Electronics' && p.category.includes('Electronics')) ||
        (selectedCategory === 'Home & Living' && (p.category.includes('Home') || p.category.includes('Living'))) ||
        (selectedCategory === 'Beauty & Health' && (p.category.includes('Beauty') || p.category.includes('Health')));

      // 3. Price range filter
      const matchPrice = p.price >= priceMin && p.price <= priceMax;

      // 4. Brand filter
      const brandLower = selectedBrand.trim().toLowerCase();
      const matchBrand =
        !brandLower ||
        (p.brand &&
          (p.brand.toLowerCase() === brandLower ||
            p.brand.toLowerCase().includes(brandLower))) ||
        (p.seller?.name && p.seller.name.toLowerCase().includes(brandLower)) ||
        p.title.toLowerCase().includes(brandLower) ||
        (p.description && p.description.toLowerCase().includes(brandLower));

      // 5 & 6. Supplier location / Country, District & optional Thana filter
      const matchLocation = doesProductMatchLocationFilter(
        p,
        selectedCountry,
        selectedCity,
        selectedThana
      );

      // 7. Rating filter
      const matchRating = minRating === null || (p.rating || 0) >= minRating;

      // 8. Seller Level filter (Bronze, Silver, Gold)
      const matchSellerLevel = matchesSellerLevelFilter(
        resolveProductSellerLevel(p),
        selectedSellerLevel
      );

      // 9. Search keyword
      const qLower = searchQuery.toLowerCase();
      const matchSearch =
        !searchQuery ||
        p.title.toLowerCase().includes(qLower) ||
        p.category.toLowerCase().includes(qLower) ||
        (p.brand && p.brand.toLowerCase().includes(qLower)) ||
        p.seller.name.toLowerCase().includes(qLower);

      return (
        matchSegment &&
        matchCategory &&
        matchPrice &&
        matchBrand &&
        matchLocation &&
        matchRating &&
        matchSellerLevel &&
        matchSearch
      );
    });

    return result;
  }, [
    products,
    activeSegment,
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

  // Automatically reset visibleCount back to pageSize when any filter, search, or pageSize changes
  useEffect(() => {
    setVisibleCount(pageSize);
  }, [
    activeSegment,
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

  // Paginated products based on visible count
  const displayedProducts = useMemo(() => {
    return filteredProducts.slice(0, visibleCount);
  }, [filteredProducts, visibleCount]);

  // Clear all filters handler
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
    setActiveSegment('all');
  };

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
    if (activeSegment !== 'all') count++;
    return count;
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
    activeSegment,
  ]);

  return (
    <div className="py-6 sm:py-8 bg-muted/40 min-h-[calc(100vh-200px)]">
      <div className="max-w-[1720px] mx-auto px-3 sm:px-4 lg:px-4">
        {/* Breadcrumb & Clean Page Heading */}
        <div className="mb-4 sm:mb-6">
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
            <span>Home</span>
            <span>/</span>
            <span className="text-primary font-semibold">Shop Catalog</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground font-display tracking-tight">
            Explore All Products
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
              selectedVendorType={activeSegment}
              onSelectVendorType={setActiveSegment}
              onClearAllFilters={handleClearAllFilters}
              categoryCounts={categoryCounts}
              totalProductsCount={filteredProducts.length}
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
                      onClick={() => onSelectCategory(null)}
                      variant="ghost" size="icon"
                    >
                      <X />
                    </Button>
                  </span>
                )}
                {(priceMin > 0 || priceMax < 10000) && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-primary/8 border border-primary/30 text-primary">
                    <span>Price: ৳{priceMin} - ৳{priceMax}</span>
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
                {activeSegment !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-primary/8 border border-primary/30 text-primary">
                    <span className="capitalize">Type: {activeSegment}</span>
                    <Button
                      type="button"
                      onClick={() => setActiveSegment('all')}
                      variant="ghost" size="icon"
                    >
                      <X />
                    </Button>
                  </span>
                )}
              </div>
            )}

            {/* Product Grid */}
            {filteredProducts.length === 0 ? (
              <div className="bg-card rounded-2xl border border-border p-12 text-center flex flex-col items-center justify-center">
                <ShoppingBag className="w-12 h-12 text-muted-foreground mb-3" />
                <h3 className="text-base font-bold text-foreground">
                  No products match your filters
                </h3>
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
                  <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5">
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
                  totalCount={filteredProducts.length}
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
                  Filter Products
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
                selectedVendorType={activeSegment}
                onSelectVendorType={setActiveSegment}
                onClearAllFilters={handleClearAllFilters}
                categoryCounts={categoryCounts}
                totalProductsCount={filteredProducts.length}
              />
            </div>

            {/* Drawer Footer */}
            <div className="p-3.5 bg-card border-t border-border">
              <Button
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                size="lg" className="w-full"
              >
                Show {filteredProducts.length} Results
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
};

