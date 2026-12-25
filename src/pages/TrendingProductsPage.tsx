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
import { Flame, ShoppingBag, Filter, X, ArrowLeft, } from 'lucide-react';
import { Button } from '../components/ui/button';
import { NativeSelect, NativeSelectOption } from '../components/ui/native-select';
import { Sheet, SheetContent, SheetTitle } from '../components/ui/sheet';
import { Card } from '../components/ui/card';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription, EmptyContent } from '../components/ui/empty';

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
    <div className="w-full min-h-screen bg-muted/40 pb-16">
      {/* Page Header */}
      <div className="bg-card border-b border-border py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1720px] mx-auto">
          <Button
            type="button"
            onClick={() => onNavigatePage('home', '/')}
            variant="ghost" size="sm" className="mb-4"
          >
            <ArrowLeft data-icon="inline-start" />
            <span>Back to Home</span>
          </Button>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-primary/8 text-primary flex items-center justify-center shadow-xs">
                <Flame className="w-6 h-6 text-primary" />
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-primary">
                  7-Day Weighted Activity Score
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight font-display">
                  Trending Products
                </h1>
              </div>
            </div>

            <Button
              type="button"
              onClick={() => setIsMobileDrawerOpen(true)}
              variant="outline" size="lg" className="lg:hidden"
            >
              <Filter data-icon="inline-start" />
              <span>Filters ({filteredProducts.length})</span>
            </Button>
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
            <Card className="p-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 overflow-visible">
              <div className="text-xs font-bold text-muted-foreground">
                Showing <span className="text-primary">{displayedProducts.length}</span> of <span className="text-foreground">{filteredProducts.length}</span> trending products
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground font-medium">Sort by:</span>
                  <div className="relative">
                    <NativeSelect aria-label="Featured Picks"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as any)}
                    >
                      <NativeSelectOption value="featured">Featured Picks</NativeSelectOption>
                      <NativeSelectOption value="price-low">Price: Low to High</NativeSelectOption>
                      <NativeSelectOption value="price-high">Price: High to Low</NativeSelectOption>
                      <NativeSelectOption value="rating">Highest Rated</NativeSelectOption>
                    </NativeSelect>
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
            </Card>

            {isLoading ? (
              <div className="py-20 text-center">
                <div className="inline-block w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                <p className="text-xs text-muted-foreground mt-3 font-medium">Loading trending products...</p>
              </div>
            ) : filteredProducts.length === 0 ? (
              <Empty className="bg-card rounded-2xl border border-border mt-4">
<EmptyHeader>
<EmptyMedia variant="icon">
<ShoppingBag />
</EmptyMedia>
<EmptyTitle>No trending products found</EmptyTitle>
<EmptyDescription>
                  Try clearing your filters or check back as activity rolls in.
                </EmptyDescription>
</EmptyHeader>
<EmptyContent>
<Button
                  type="button"
                  onClick={handleClearAllFilters}
                  size="lg" className="mt-4"
                >
                  Clear All Filters
                </Button>
</EmptyContent>
</Empty>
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
        <Sheet open onOpenChange={(open) => !open && setIsMobileDrawerOpen(false)}>
          <SheetContent
            side="left"
            showCloseButton={false}
            aria-describedby={undefined}
            className="p-0 data-[side=left]:w-[85vw] data-[side=left]:sm:max-w-xs bg-muted gap-0 overflow-y-auto lg:hidden"
          >
            <div className="p-4 bg-card border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-primary" />
                <SheetTitle className="font-bold text-sm text-foreground">Filter Trending</SheetTitle>
              </div>
              <Button aria-label="Close"
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                variant="secondary" size="icon"
              >
                <X />
              </Button>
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
            <div className="p-3 bg-card border-t border-border">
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
