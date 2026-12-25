import React, { useState, useEffect, useMemo } from 'react';
import {
  Store,
  Star,
  X,
  Filter,
  RotateCcw,
  Search,
  MapPin,
} from 'lucide-react';
import { Seller } from '../types/marketplace';
import { SellerProfileCard, mapPublicSellerRecord } from '../components/SellerProfileCard';
import { usePagination } from '../hooks/usePagination';
import PaginationControl from '../components/PaginationControl';
import {
  SELLER_LEVEL_OPTIONS,
  SellerLevelFilterValue,
  resolveSellerDirectoryLevel,
  matchesSellerLevelFilter,
  formatSellerLevelDisplayName,
} from '../utils/sellerLevelFilter';
import {
  usePublicLocations,
  resolveDistrictsForCountryName,
  resolveActiveThanasForDistrict,
  doesSellerMatchLocationFilter,
  PublicLocationsPayload,
} from '../services/locationService';
import { Button } from '../components/ui/button';
import { NativeSelect, NativeSelectOption } from '../components/ui/native-select';
import { Input } from '../components/ui/input';
import { Sheet, SheetContent, SheetTitle } from '../components/ui/sheet';
import { Card } from '../components/ui/card';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription, EmptyContent } from '../components/ui/empty';
import { Badge } from '../components/ui/badge';

interface SellersPageProps {
  onVisitSeller?: (seller: Seller) => void;
  onNavigatePage: (pageId: string, urlPath?: string) => void;
}

type SellerVendorRoleFilter = 'all' | 'Retailer' | 'Wholesaler' | 'Importer';
type SellerSortBy = 'featured' | 'rating' | 'reviews' | 'products' | 'sales';

interface SellerDirectoryFilterPanelProps {
  categories: Array<{ name: string; count: number }>;
  centralLocations: PublicLocationsPayload;
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  selectedCountry: string;
  onSelectCountry: (country: string) => void;
  selectedDistrict: string;
  onSelectDistrict: (district: string) => void;
  selectedThana: string;
  onSelectThana: (thana: string) => void;
  minRating: number | null;
  onSelectRating: (rating: number | null) => void;
  selectedSellerLevel: SellerLevelFilterValue;
  onSelectSellerLevel: (level: SellerLevelFilterValue) => void;
  selectedVendorType: SellerVendorRoleFilter;
  onSelectVendorType: (type: SellerVendorRoleFilter) => void;
  sellerLevelCounts: Record<'bronze' | 'silver' | 'gold', number>;
  totalSellersCount: number;
  onClearAllFilters: () => void;
}

const SellerDirectoryFilterPanel: React.FC<SellerDirectoryFilterPanelProps> = ({
  categories,
  centralLocations,
  selectedCategory,
  onSelectCategory,
  selectedCountry,
  onSelectCountry,
  selectedDistrict,
  onSelectDistrict,
  selectedThana,
  onSelectThana,
  minRating,
  onSelectRating,
  selectedSellerLevel,
  onSelectSellerLevel,
  selectedVendorType,
  onSelectVendorType,
  sellerLevelCounts,
  totalSellersCount,
  onClearAllFilters,
}) => {
  const displaySettings = centralLocations.displaySettings?.sellers || {
    page_key: 'sellers',
    label: 'Seller Page',
    show_country: true,
    show_district: true,
    show_thana: false,
  };
  const showCountry = displaySettings.show_country !== false;
  const showDistrict = displaySettings.show_district !== false;
  const showThana = Boolean(displaySettings.show_thana);

  const availableCountries = centralLocations.countries;
  const availableDistricts = useMemo(() => {
    if (selectedCountry) {
      return resolveDistrictsForCountryName(centralLocations, selectedCountry);
    }
    return !showCountry ? centralLocations.districts : [];
  }, [centralLocations, selectedCountry, showCountry]);

  const availableThanas = useMemo(() => {
    if (!showThana || !selectedDistrict) return [];
    return resolveActiveThanasForDistrict(centralLocations, selectedDistrict);
  }, [centralLocations, showThana, selectedDistrict]);
  return (
    <div className="w-full space-y-3.5 select-none text-foreground">
      {/* 1. Categories Filter Block */}
      <Card className="block p-4 sm:p-4.5 gap-0 overflow-visible">
        <div className="border-b border-primary/20 pb-2.5 mb-3 flex items-center justify-between">
          <h3 className="font-bold text-sm sm:text-base text-foreground font-display">
            Categories
          </h3>
          {selectedCategory && (
            <Button
              type="button"
              onClick={() => onSelectCategory('')}
              variant="link" size="sm"
            >
              Clear
            </Button>
          )}
        </div>

        <div className="relative">
          <NativeSelect
            aria-label="Filter sellers by category"
            value={selectedCategory}
            onChange={(e) => onSelectCategory(e.target.value)}
            className="w-full"
          >
            <NativeSelectOption value="">All Categories ({totalSellersCount})</NativeSelectOption>
            {categories.map((cat) => (
              <NativeSelectOption key={cat.name} value={cat.name}>
                {cat.name} ({cat.count})
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      </Card>

      {/* 2. Supplier Location Filter Block (Central Location DB) */}
      {(showCountry || showDistrict || showThana) && (
        <Card
          data-testid="sellers-location-filter"
          className="block p-4 sm:p-4.5 gap-0 overflow-visible"
        >
          <div className="border-b border-primary/20 pb-2.5 mb-3 flex items-center justify-between">
            <h3 className="font-bold text-sm sm:text-base text-foreground font-display">
              Supplier Location
            </h3>
            {(selectedCountry || selectedDistrict || selectedThana) && (
              <Button
                type="button"
                onClick={() => {
                  onSelectCountry('');
                  onSelectDistrict('');
                  onSelectThana('');
                }}
                variant="link" size="sm"
              >
                Clear
              </Button>
            )}
          </div>

          {showCountry && (
            <div className="mb-3">
              <label className="block text-2xs font-bold text-muted-foreground mb-1.5">
                Select Country
              </label>
              <div className="relative">
                <NativeSelect
                  aria-label="Filter sellers by country"
                  value={selectedCountry}
                  onChange={(e) => {
                    onSelectCountry(e.target.value);
                    onSelectDistrict('');
                    onSelectThana('');
                  }}
                  className="w-full"
                >
                  <NativeSelectOption value="">All Countries</NativeSelectOption>
                  {availableCountries.map((loc) => (
                    <NativeSelectOption key={loc.id} value={loc.name}>
                      {loc.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            </div>
          )}

          {showDistrict && (!showCountry || (selectedCountry && availableDistricts.length > 0)) && (
            <div className={showCountry ? 'pt-2 border-t border-border' : ''}>
              <label className="block text-2xs font-bold text-muted-foreground mb-1.5 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-primary" />
                <span>
                  {selectedCountry ? `Select District (${selectedCountry})` : 'Select District'}
                </span>
              </label>
              <div className="relative">
                <NativeSelect
                  aria-label="Filter sellers by district"
                  value={selectedDistrict}
                  onChange={(e) => {
                    onSelectDistrict(e.target.value);
                    onSelectThana('');
                  }}
                  className="w-full"
                >
                  <NativeSelectOption value="">
                    {selectedCountry ? `All Districts in ${selectedCountry}` : 'All Districts'}
                  </NativeSelectOption>
                  {availableDistricts.map((dist) => (
                    <NativeSelectOption key={dist.id} value={dist.name}>
                      {showCountry || !dist.country_name
                        ? dist.name
                        : `${dist.name} (${dist.country_name})`}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            </div>
          )}

          {showThana && selectedDistrict && availableThanas.length > 0 && (
            <div className="pt-2.5 mt-2.5 border-t border-border">
              <label className="block text-2xs font-bold text-muted-foreground mb-1.5">
                Select Thana ({selectedDistrict})
              </label>
              <div className="relative">
                <NativeSelect
                  aria-label="Filter sellers by thana"
                  value={selectedThana}
                  onChange={(e) => onSelectThana(e.target.value)}
                  className="w-full"
                >
                  <NativeSelectOption value="">All Thanas in {selectedDistrict}</NativeSelectOption>
                  {availableThanas.map((thana) => (
                    <NativeSelectOption key={thana} value={thana}>
                      {thana}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* 3. Rating Filter Block */}
      <Card className="block p-4 sm:p-4.5 gap-0 overflow-visible">
        <div className="border-b border-primary/20 pb-2.5 mb-3 flex items-center justify-between">
          <h3 className="font-bold text-sm sm:text-base text-foreground font-display">
            Rating
          </h3>
          {minRating !== null && (
            <Button
              type="button"
              onClick={() => onSelectRating(null)}
              variant="link" size="sm"
            >
              Clear
            </Button>
          )}
        </div>

        <div className="space-y-2.5">
          {[5, 4, 3].map((stars) => {
            const isSelected = minRating === stars;
            return (
              <Button variant="plain" size="plain"
                key={stars}
                type="button"
                onClick={() => onSelectRating(isSelected ? null : stars)}
                className="w-full flex items-center gap-2.5 group cursor-pointer py-0.5 text-left"
              >
                <div
                  className={`w-4 h-4 rounded-full border-2 transition-all flex items-center justify-center shrink-0 ${
                    isSelected
                      ? 'border-primary bg-card ring-2 ring-ring/20'
                      : 'border-primary/60 group-hover:border-primary'
                  }`}
                >
                  {isSelected && (
                    <div className="w-2 h-2 rounded-full bg-primary" />
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <div className="flex items-center gap-0.5 text-rating">
                    {[1, 2, 3, 4, 5].map((idx) => (
                      <Star
                        key={idx}
                        className={`w-3.5 h-3.5 ${
                          idx <= stars
                            ? 'fill-rating text-rating'
                            : 'fill-muted-foreground text-muted-foreground'
                        }`}
                      />
                    ))}
                  </div>
                  {stars < 5 && (
                    <span className="text-2xs font-semibold text-muted-foreground">
                      & Up
                    </span>
                  )}
                </div>
              </Button>
            );
          })}
        </div>
      </Card>

      {/* 4. Seller Level Filter Block (Bronze, Silver, Gold) */}
      <Card
        data-testid="sidebar-seller-level-filter"
        className="block p-4 sm:p-4.5 gap-0 overflow-visible"
      >
        <div className="border-b border-primary/20 pb-2.5 mb-3 flex items-center justify-between">
          <h3 className="font-bold text-sm sm:text-base text-foreground font-display">
            Seller Level
          </h3>
          {selectedSellerLevel !== 'all' && (
            <Button
              type="button"
              onClick={() => onSelectSellerLevel('all')}
              variant="link" size="sm"
            >
              All
            </Button>
          )}
        </div>

        <div className="space-y-2.5" role="radiogroup" aria-label="Seller Level">
          {SELLER_LEVEL_OPTIONS.map((option) => {
            const isSelected = selectedSellerLevel === option.value;
            return (
              <Button variant="plain" size="plain"
                key={option.value}
                type="button"
                role="radio"
                aria-checked={isSelected}
                data-testid={`seller-level-option-${option.value}`}
                onClick={() =>
                  onSelectSellerLevel(isSelected ? 'all' : option.value)
                }
                className="w-full flex items-center gap-2.5 group cursor-pointer py-0.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded-md"
              >
                <div
                  className={`w-4 h-4 rounded-full border-2 transition-all flex items-center justify-center shrink-0 ${
                    isSelected
                      ? 'border-primary bg-card ring-2 ring-ring/20'
                      : 'border-primary/60 group-hover:border-primary'
                  }`}
                >
                  {isSelected && (
                    <div className="w-2 h-2 rounded-full bg-primary" />
                  )}
                </div>
                <span
                  className={`text-xs ${
                    isSelected
                      ? 'font-bold text-primary'
                      : 'font-semibold text-foreground group-hover:text-foreground'
                  }`}
                >
                  {option.label}
                </span>
                <span className="ml-auto text-2xs font-semibold text-muted-foreground tabular-nums">
                  {sellerLevelCounts[option.value]}
                </span>
              </Button>
            );
          })}
        </div>
      </Card>

      {/* 5. Vendor Type Filter Block */}
      <Card className="block p-4 sm:p-4.5 gap-0 overflow-visible">
        <div className="border-b border-primary/20 pb-2.5 mb-3 flex items-center justify-between">
          <h3 className="font-bold text-sm sm:text-base text-foreground font-display">
            Vendor Type
          </h3>
          {selectedVendorType !== 'all' && (
            <Button
              type="button"
              onClick={() => onSelectVendorType('all')}
              variant="link" size="sm"
            >
              All
            </Button>
          )}
        </div>

        <div className="space-y-2.5">
          {(['Retailer', 'Wholesaler', 'Importer'] as const).map((type) => {
            const isSelected = selectedVendorType === type;
            return (
              <Button variant="plain" size="plain"
                key={type}
                type="button"
                onClick={() => onSelectVendorType(isSelected ? 'all' : type)}
                className="w-full flex items-center gap-2.5 group cursor-pointer py-0.5 text-left"
              >
                <div
                  className={`w-4 h-4 rounded-full border-2 transition-all flex items-center justify-center shrink-0 ${
                    isSelected
                      ? 'border-primary bg-card ring-2 ring-ring/20'
                      : 'border-primary/60 group-hover:border-primary'
                  }`}
                >
                  {isSelected && (
                    <div className="w-2 h-2 rounded-full bg-primary" />
                  )}
                </div>
                <span
                  className={`text-xs ${
                    isSelected
                      ? 'font-bold text-primary'
                      : 'font-semibold text-foreground group-hover:text-foreground'
                  }`}
                >
                  {type}
                </span>
              </Button>
            );
          })}
        </div>
      </Card>

      {/* 6. Red "Clear All Filters" Reset Button */}
      <Button
        type="button"
        onClick={onClearAllFilters}
        variant="destructive" size="lg" className="w-full"
      >
        <X data-icon="inline-start" />
        <span>Clear All Filters</span>
      </Button>
    </div>
  );
};

export const SellersPage: React.FC<SellersPageProps> = ({
  onVisitSeller,
  onNavigatePage,
}) => {
  const [sellersList, setSellersList] = useState<Seller[]>([]);
  const [loading, setLoading] = useState(true);
  const { locations: centralLocations } = usePublicLocations();

  // Filter & Sort States
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedCountry, setSelectedCountry] = useState<string>('');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('');
  const [selectedThana, setSelectedThana] = useState<string>('');
  const [minRating, setMinRating] = useState<number | null>(null);
  const [selectedSellerLevel, setSelectedSellerLevel] =
    useState<SellerLevelFilterValue>('all');
  const [selectedVendorType, setSelectedVendorType] =
    useState<SellerVendorRoleFilter>('all');
  const [sortBy, setSortBy] = useState<SellerSortBy>('featured');
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    const fetchSellers = async (attempt = 0) => {
      try {
        const res = await fetch('/api/sellers/public');
        if (res.ok) {
          const contentType = res.headers?.get?.('content-type') || '';
          if (contentType.includes('text/html')) {
            if (attempt === 0 && active) {
              await new Promise((r) => setTimeout(r, 400));
              if (active) return fetchSellers(1);
            }
            return;
          }
          const data = await res.json();
          if (active && data.success && Array.isArray(data.sellers)) {
            setSellersList(data.sellers.map(mapPublicSellerRecord));
          }
        }
      } catch (err) {
        console.error('Failed to fetch public sellers:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchSellers();
    return () => {
      active = false;
    };
  }, []);

  // Derive category & location facets from loaded sellers
  const categories = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of sellersList) {
      const cat = String(s.primaryCategory || '').trim();
      if (cat) {
        map.set(cat, (map.get(cat) || 0) + 1);
      }
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [sellersList]);

  const sellerLevelCounts = useMemo(() => {
    const counts = { bronze: 0, silver: 0, gold: 0 };
    for (const s of sellersList) {
      const tier = resolveSellerDirectoryLevel(s);
      if (tier) {
        counts[tier] += 1;
      }
    }
    return counts;
  }, [sellersList]);

  const filteredSellers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const result = sellersList.filter((s) => {
      if (q) {
        const matchesSearch =
          s.name.toLowerCase().includes(q) ||
          s.role.toLowerCase().includes(q) ||
          String(s.primaryCategory || '').toLowerCase().includes(q) ||
          String(s.location || '').toLowerCase().includes(q);
        if (!matchesSearch) return false;
      }

      if (
        selectedCategory &&
        String(s.primaryCategory || '').trim().toLowerCase() !==
          selectedCategory.trim().toLowerCase()
      ) {
        return false;
      }

      if (
        (selectedCountry || selectedDistrict || selectedThana) &&
        !doesSellerMatchLocationFilter(
          s,
          selectedCountry,
          selectedDistrict,
          centralLocations,
          selectedThana
        )
      ) {
        return false;
      }

      if (minRating !== null && Number(s.rating || 0) < minRating) {
        return false;
      }

      if (
        !matchesSellerLevelFilter(
          resolveSellerDirectoryLevel(s),
          selectedSellerLevel
        )
      ) {
        return false;
      }

      if (
        selectedVendorType !== 'all' &&
        String(s.role || '').trim().toLowerCase() !==
          selectedVendorType.toLowerCase()
      ) {
        return false;
      }

      return true;
    });

    if (sortBy === 'rating') {
      result.sort(
        (a, b) =>
          Number(b.rating || 0) - Number(a.rating || 0) ||
          Number(b.reviewsCount || 0) - Number(a.reviewsCount || 0)
      );
    } else if (sortBy === 'reviews') {
      result.sort(
        (a, b) =>
          Number(b.reviewsCount || 0) - Number(a.reviewsCount || 0) ||
          Number(b.rating || 0) - Number(a.rating || 0)
      );
    } else if (sortBy === 'products') {
      result.sort(
        (a, b) => Number(b.productsCount || 0) - Number(a.productsCount || 0)
      );
    } else if (sortBy === 'sales') {
      result.sort(
        (a, b) => Number(b.salesCount || 0) - Number(a.salesCount || 0)
      );
    }

    return result;
  }, [
    sellersList,
    searchTerm,
    selectedCategory,
    selectedCountry,
    selectedDistrict,
    selectedThana,
    centralLocations,
    minRating,
    selectedSellerLevel,
    selectedVendorType,
    sortBy,
  ]);

  const sellersPagination = usePagination({
    totalItems: filteredSellers.length,
    resetKey: [
      searchTerm,
      selectedCategory,
      selectedCountry,
      selectedDistrict,
      selectedThana,
      minRating,
      selectedSellerLevel,
      selectedVendorType,
      sortBy,
    ],
  });
  const paginatedSellers = sellersPagination.paginateItems(filteredSellers);

  const handleClearAllFilters = () => {
    setSearchTerm('');
    setSelectedCategory('');
    setSelectedCountry('');
    setSelectedDistrict('');
    setSelectedThana('');
    setMinRating(null);
    setSelectedSellerLevel('all');
    setSelectedVendorType('all');
  };

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (searchTerm.trim()) count++;
    if (selectedCategory) count++;
    if (selectedCountry) count++;
    if (selectedDistrict) count++;
    if (selectedThana) count++;
    if (minRating !== null) count++;
    if (selectedSellerLevel !== 'all') count++;
    if (selectedVendorType !== 'all') count++;
    return count;
  }, [
    searchTerm,
    selectedCategory,
    selectedCountry,
    selectedDistrict,
    selectedThana,
    minRating,
    selectedSellerLevel,
    selectedVendorType,
  ]);

  const handleViewProfile = (seller: Seller) => {
    if (onNavigatePage) {
      onNavigatePage('user-profile', `/profile/${encodeURIComponent(seller.id)}`);
    } else if (onVisitSeller) {
      onVisitSeller(seller);
    }
  };

  return (
    <div className="py-6 sm:py-8 bg-muted/40 min-h-[calc(100vh-200px)]">
      <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-5">
          <Button
            type="button"
            onClick={() => onNavigatePage('home', '/')}
            variant="ghost" size="sm"
          >
            Home
          </Button>
          <span>/</span>
          <span className="text-primary font-semibold">Verified Sellers Directory</span>
        </div>

        {/* Grid of Sellers or Empty State */}
        {loading ? (
          <div className="py-20 text-center text-xs text-muted-foreground">Loading directory...</div>
        ) : sellersList.length === 0 ? (
          <Empty className="bg-card rounded-3xl border border-border">
<EmptyHeader>
<EmptyMedia variant="icon">
<Store />
</EmptyMedia>
<EmptyTitle>No Approved Sellers Found</EmptyTitle>
<EmptyDescription>
              There are currently no active approved merchants in the directory.
            </EmptyDescription>
</EmptyHeader>
</Empty>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Desktop Left Filter Sidebar */}
            <aside
              className="hidden lg:block lg:col-span-3 sticky top-[144px] max-h-[calc(100vh-160px)] overflow-y-auto overscroll-contain pr-1.5 custom-scrollbar shrink-0 select-none"
              style={{
                position: 'sticky',
                top: '144px',
                maxHeight: 'calc(100vh - 160px)',
              }}
            >
              <SellerDirectoryFilterPanel
                categories={categories}
                centralLocations={centralLocations}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                selectedCountry={selectedCountry}
                onSelectCountry={setSelectedCountry}
                selectedDistrict={selectedDistrict}
                onSelectDistrict={setSelectedDistrict}
                selectedThana={selectedThana}
                onSelectThana={setSelectedThana}
                minRating={minRating}
                onSelectRating={setMinRating}
                selectedSellerLevel={selectedSellerLevel}
                onSelectSellerLevel={setSelectedSellerLevel}
                selectedVendorType={selectedVendorType}
                onSelectVendorType={setSelectedVendorType}
                sellerLevelCounts={sellerLevelCounts}
                totalSellersCount={sellersList.length}
                onClearAllFilters={handleClearAllFilters}
              />
            </aside>

            {/* Main Seller Directory Content */}
            <div className="lg:col-span-9 space-y-5">
              {/* Top Toolbar */}
              <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs flex-row overflow-visible">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                  <Button
                    type="button"
                    onClick={() => setIsMobileDrawerOpen(true)}
                    variant="outline" className="lg:hidden"
                  >
                    <Filter data-icon="inline-start" />
                    <span>Filters</span>
                    {activeFiltersCount > 0 && (
                      <span className="w-4.5 h-4.5 rounded-full bg-primary text-primary-foreground text-2xs flex items-center justify-center font-bold">
                        {activeFiltersCount}
                      </span>
                    )}
                  </Button>

                  <div className="relative flex-1 max-w-xs">
                    <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search seller store or category..."
                      aria-label="Search sellers"
                      className="pl-8 pr-7"
                    />
                    {searchTerm && (
                      <Button
                        type="button"
                        onClick={() => setSearchTerm('')}
                        aria-label="Clear search"
                        variant="ghost" size="icon" className="absolute right-2.5 top-1/2 -translate-y-1/2"
                      >
                        <X />
                      </Button>
                    )}
                  </div>

                  {activeFiltersCount > 0 && (
                    <Button
                      type="button"
                      onClick={handleClearAllFilters}
                      variant="ghost"
                    >
                      <RotateCcw data-icon="inline-start" />
                      <span>Reset All ({activeFiltersCount})</span>
                    </Button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 ml-auto">
                  <span className="text-muted-foreground font-medium tabular-nums">
                    <strong className="text-foreground">{filteredSellers.length}</strong> sellers found
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-muted-foreground font-medium hidden sm:inline">Sort by:</span>
                    <div className="relative">
                      <NativeSelect
                        aria-label="Sort sellers"
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as SellerSortBy)}
                      >
                        <NativeSelectOption value="featured">Featured Merchants</NativeSelectOption>
                        <NativeSelectOption value="rating">Highest Rated</NativeSelectOption>
                        <NativeSelectOption value="reviews">Most Reviews</NativeSelectOption>
                        <NativeSelectOption value="products">Most Products</NativeSelectOption>
                        <NativeSelectOption value="sales">Most Sales</NativeSelectOption>
                      </NativeSelect>
                    </div>
                  </div>
                </div>
              </Card>

              {/* Active Filter Chips */}
              {activeFiltersCount > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <span className="text-2xs font-bold text-muted-foreground uppercase tracking-wider">
                    Active Filters:
                  </span>
                  {selectedCategory && (
                    <Badge variant="soft" >
                      <span>Category: {selectedCategory}</span>
                      <Button aria-label="Clear"
                        type="button"
                        onClick={() => setSelectedCategory('')}
                        variant="ghost" size="icon"
                      >
                        <X />
                      </Button>
                    </Badge>
                  )}
                  {selectedCountry && (
                    <Badge variant="soft" >
                      <span>Country: {selectedCountry}</span>
                      <Button aria-label="Clear"
                        type="button"
                        onClick={() => {
                          setSelectedCountry('');
                          setSelectedDistrict('');
                          setSelectedThana('');
                        }}
                        variant="ghost" size="icon"
                      >
                        <X />
                      </Button>
                    </Badge>
                  )}
                  {selectedDistrict && (
                    <Badge variant="soft" >
                      <span>District: {selectedDistrict}</span>
                      <Button aria-label="Clear"
                        type="button"
                        onClick={() => {
                          setSelectedDistrict('');
                          setSelectedThana('');
                        }}
                        variant="ghost" size="icon"
                      >
                        <X />
                      </Button>
                    </Badge>
                  )}
                  {selectedThana && (
                    <Badge variant="soft" >
                      <span>Thana: {selectedThana}</span>
                      <Button aria-label="Clear"
                        type="button"
                        onClick={() => setSelectedThana('')}
                        variant="ghost" size="icon"
                      >
                        <X />
                      </Button>
                    </Badge>
                  )}
                  {minRating !== null && (
                    <Badge variant="soft" >
                      <span>Rating: {minRating}★ & Up</span>
                      <Button aria-label="Close"
                        type="button"
                        onClick={() => setMinRating(null)}
                        variant="ghost" size="icon"
                      >
                        <X />
                      </Button>
                    </Badge>
                  )}
                  {selectedSellerLevel !== 'all' && (
                    <Badge variant="soft" >
                      <span>Seller Level: {formatSellerLevelDisplayName(selectedSellerLevel)}</span>
                      <Button aria-label="Close"
                        type="button"
                        onClick={() => setSelectedSellerLevel('all')}
                        variant="ghost" size="icon"
                      >
                        <X />
                      </Button>
                    </Badge>
                  )}
                  {selectedVendorType !== 'all' && (
                    <Badge variant="soft" >
                      <span>Vendor Type: {selectedVendorType}</span>
                      <Button aria-label="Close"
                        type="button"
                        onClick={() => setSelectedVendorType('all')}
                        variant="ghost" size="icon"
                      >
                        <X />
                      </Button>
                    </Badge>
                  )}
                </div>
              )}

              {/* Filtered Grid or Filtered Empty State */}
              {filteredSellers.length === 0 ? (
                <Empty className="bg-card rounded-2xl border border-border">
<EmptyHeader>
<EmptyMedia variant="icon">
<Store />
</EmptyMedia>
<EmptyTitle>
                    No sellers match your filters
                  </EmptyTitle>
<EmptyDescription>
                    Try clearing some filter criteria or selecting a different seller level to view matching merchants.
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-5">
                    {paginatedSellers.map((seller) => (
                      <SellerProfileCard
                        key={seller.id}
                        seller={seller}
                        onViewProfile={handleViewProfile}
                        compactMobile
                      />
                    ))}
                  </div>
                  <Card className="block mt-8 overflow-hidden gap-0 py-0">
                    <PaginationControl
                      page={sellersPagination.page}
                      totalPages={sellersPagination.totalPages}
                      totalItems={sellersPagination.totalItems}
                      pageSize={sellersPagination.pageSize}
                      onPageChange={sellersPagination.setPage}
                      onPageSizeChange={sellersPagination.setPageSize}
                      itemLabel="sellers"
                      hideWhenEmpty
                      className="border-t-0"
                    />
                  </Card>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Mobile Filter Drawer */}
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
                <SheetTitle className="font-bold text-sm text-foreground font-display">
                  Filter Sellers
                </SheetTitle>
              </div>
              <Button aria-label="Close"
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                variant="secondary" size="icon"
              >
                <X />
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-3.5 custom-scrollbar">
              <SellerDirectoryFilterPanel
                categories={categories}
                centralLocations={centralLocations}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                selectedCountry={selectedCountry}
                onSelectCountry={setSelectedCountry}
                selectedDistrict={selectedDistrict}
                onSelectDistrict={setSelectedDistrict}
                selectedThana={selectedThana}
                onSelectThana={setSelectedThana}
                minRating={minRating}
                onSelectRating={setMinRating}
                selectedSellerLevel={selectedSellerLevel}
                onSelectSellerLevel={setSelectedSellerLevel}
                selectedVendorType={selectedVendorType}
                onSelectVendorType={setSelectedVendorType}
                sellerLevelCounts={sellerLevelCounts}
                totalSellersCount={sellersList.length}
                onClearAllFilters={handleClearAllFilters}
              />
            </div>

            <div className="p-3.5 bg-card border-t border-border">
              <Button
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                size="lg" className="w-full"
              >
                Show {filteredSellers.length} Results
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
};
