import React, { useState, useEffect, useMemo } from 'react';
import {
  Store,
  Star,
  X,
  ChevronDown,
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
    <div className="w-full space-y-3.5 select-none text-slate-800">
      {/* 1. Categories Filter Block */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 sm:p-4.5">
        <div className="border-b border-teal-50/80 pb-2.5 mb-3 flex items-center justify-between">
          <h3 className="font-extrabold text-sm sm:text-[15px] text-slate-900 font-display">
            Categories
          </h3>
          {selectedCategory && (
            <button
              type="button"
              onClick={() => onSelectCategory('')}
              className="text-[10px] text-[#008080] font-bold hover:underline cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="relative">
          <select
            aria-label="Filter sellers by category"
            value={selectedCategory}
            onChange={(e) => onSelectCategory(e.target.value)}
            className="w-full appearance-none px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]/30 cursor-pointer pr-9 transition-colors"
          >
            <option value="">All Categories ({totalSellersCount})</option>
            {categories.map((cat) => (
              <option key={cat.name} value={cat.name}>
                {cat.name} ({cat.count})
              </option>
            ))}
          </select>
          <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>

      {/* 2. Supplier Location Filter Block (Central Location DB) */}
      {(showCountry || showDistrict || showThana) && (
        <div
          data-testid="sellers-location-filter"
          className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 sm:p-4.5"
        >
          <div className="border-b border-teal-50/80 pb-2.5 mb-3 flex items-center justify-between">
            <h3 className="font-extrabold text-sm sm:text-[15px] text-slate-900 font-display">
              Supplier Location
            </h3>
            {(selectedCountry || selectedDistrict || selectedThana) && (
              <button
                type="button"
                onClick={() => {
                  onSelectCountry('');
                  onSelectDistrict('');
                  onSelectThana('');
                }}
                className="text-[10px] text-[#008080] font-bold hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {showCountry && (
            <div className="mb-3">
              <label className="block text-[11px] font-bold text-slate-500 mb-1.5">
                Select Country
              </label>
              <div className="relative">
                <select
                  aria-label="Filter sellers by country"
                  value={selectedCountry}
                  onChange={(e) => {
                    onSelectCountry(e.target.value);
                    onSelectDistrict('');
                    onSelectThana('');
                  }}
                  className="w-full appearance-none px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]/30 cursor-pointer pr-9 transition-colors"
                >
                  <option value="">All Countries</option>
                  {availableCountries.map((loc) => (
                    <option key={loc.id} value={loc.name}>
                      {loc.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          )}

          {showDistrict && (!showCountry || (selectedCountry && availableDistricts.length > 0)) && (
            <div className={showCountry ? 'pt-2 border-t border-slate-100' : ''}>
              <label className="block text-[11px] font-bold text-slate-600 mb-1.5 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#008080]" />
                <span>
                  {selectedCountry ? `Select District (${selectedCountry})` : 'Select District'}
                </span>
              </label>
              <div className="relative">
                <select
                  aria-label="Filter sellers by district"
                  value={selectedDistrict}
                  onChange={(e) => {
                    onSelectDistrict(e.target.value);
                    onSelectThana('');
                  }}
                  className="w-full appearance-none px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]/30 cursor-pointer pr-9 transition-colors"
                >
                  <option value="">
                    {selectedCountry ? `All Districts in ${selectedCountry}` : 'All Districts'}
                  </option>
                  {availableDistricts.map((dist) => (
                    <option key={dist.id} value={dist.name}>
                      {showCountry || !dist.country_name
                        ? dist.name
                        : `${dist.name} (${dist.country_name})`}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          )}

          {showThana && selectedDistrict && availableThanas.length > 0 && (
            <div className="pt-2.5 mt-2.5 border-t border-slate-100">
              <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                Select Thana ({selectedDistrict})
              </label>
              <div className="relative">
                <select
                  aria-label="Filter sellers by thana"
                  value={selectedThana}
                  onChange={(e) => onSelectThana(e.target.value)}
                  className="w-full appearance-none px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:border-[#008080] cursor-pointer pr-9"
                >
                  <option value="">All Thanas in {selectedDistrict}</option>
                  {availableThanas.map((thana) => (
                    <option key={thana} value={thana}>
                      {thana}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. Rating Filter Block */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 sm:p-4.5">
        <div className="border-b border-teal-50/80 pb-2.5 mb-3 flex items-center justify-between">
          <h3 className="font-extrabold text-sm sm:text-[15px] text-slate-900 font-display">
            Rating
          </h3>
          {minRating !== null && (
            <button
              type="button"
              onClick={() => onSelectRating(null)}
              className="text-[10px] text-[#008080] font-bold hover:underline cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {[5, 4, 3].map((stars) => {
            const isSelected = minRating === stars;
            return (
              <button
                key={stars}
                type="button"
                onClick={() => onSelectRating(isSelected ? null : stars)}
                className="w-full flex items-center gap-2.5 group cursor-pointer py-0.5 text-left"
              >
                <div
                  className={`w-4 h-4 rounded-full border-2 transition-all flex items-center justify-center shrink-0 ${
                    isSelected
                      ? 'border-[#008080] bg-white ring-2 ring-[#008080]/20'
                      : 'border-teal-700/60 group-hover:border-[#008080]'
                  }`}
                >
                  {isSelected && (
                    <div className="w-2 h-2 rounded-full bg-[#008080]" />
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <div className="flex items-center gap-0.5 text-amber-400">
                    {[1, 2, 3, 4, 5].map((idx) => (
                      <Star
                        key={idx}
                        className={`w-3.5 h-3.5 ${
                          idx <= stars
                            ? 'fill-amber-400 text-amber-400'
                            : 'fill-slate-200 text-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                  {stars < 5 && (
                    <span className="text-[11px] font-semibold text-slate-500">
                      & Up
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Seller Level Filter Block (Bronze, Silver, Gold) */}
      <div
        data-testid="sidebar-seller-level-filter"
        className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 sm:p-4.5"
      >
        <div className="border-b border-teal-50/80 pb-2.5 mb-3 flex items-center justify-between">
          <h3 className="font-extrabold text-sm sm:text-[15px] text-slate-900 font-display">
            Seller Level
          </h3>
          {selectedSellerLevel !== 'all' && (
            <button
              type="button"
              onClick={() => onSelectSellerLevel('all')}
              className="text-[10px] text-[#008080] font-bold hover:underline cursor-pointer"
            >
              All
            </button>
          )}
        </div>

        <div className="space-y-2.5" role="radiogroup" aria-label="Seller Level">
          {SELLER_LEVEL_OPTIONS.map((option) => {
            const isSelected = selectedSellerLevel === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={isSelected}
                data-testid={`seller-level-option-${option.value}`}
                onClick={() =>
                  onSelectSellerLevel(isSelected ? 'all' : option.value)
                }
                className="w-full flex items-center gap-2.5 group cursor-pointer py-0.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008080]/40 rounded-md"
              >
                <div
                  className={`w-4 h-4 rounded-full border-2 transition-all flex items-center justify-center shrink-0 ${
                    isSelected
                      ? 'border-[#008080] bg-white ring-2 ring-[#008080]/20'
                      : 'border-teal-700/60 group-hover:border-[#008080]'
                  }`}
                >
                  {isSelected && (
                    <div className="w-2 h-2 rounded-full bg-[#008080]" />
                  )}
                </div>
                <span
                  className={`text-xs ${
                    isSelected
                      ? 'font-extrabold text-[#008080]'
                      : 'font-semibold text-slate-700 group-hover:text-slate-900'
                  }`}
                >
                  {option.label}
                </span>
                <span className="ml-auto text-[11px] font-semibold text-slate-400 tabular-nums">
                  {sellerLevelCounts[option.value]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Vendor Type Filter Block */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 sm:p-4.5">
        <div className="border-b border-teal-50/80 pb-2.5 mb-3 flex items-center justify-between">
          <h3 className="font-extrabold text-sm sm:text-[15px] text-slate-900 font-display">
            Vendor Type
          </h3>
          {selectedVendorType !== 'all' && (
            <button
              type="button"
              onClick={() => onSelectVendorType('all')}
              className="text-[10px] text-[#008080] font-bold hover:underline cursor-pointer"
            >
              All
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {(['Retailer', 'Wholesaler', 'Importer'] as const).map((type) => {
            const isSelected = selectedVendorType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => onSelectVendorType(isSelected ? 'all' : type)}
                className="w-full flex items-center gap-2.5 group cursor-pointer py-0.5 text-left"
              >
                <div
                  className={`w-4 h-4 rounded-full border-2 transition-all flex items-center justify-center shrink-0 ${
                    isSelected
                      ? 'border-[#008080] bg-white ring-2 ring-[#008080]/20'
                      : 'border-teal-700/60 group-hover:border-[#008080]'
                  }`}
                >
                  {isSelected && (
                    <div className="w-2 h-2 rounded-full bg-[#008080]" />
                  )}
                </div>
                <span
                  className={`text-xs ${
                    isSelected
                      ? 'font-extrabold text-[#008080]'
                      : 'font-semibold text-slate-700 group-hover:text-slate-900'
                  }`}
                >
                  {type}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 6. Red "Clear All Filters" Reset Button */}
      <button
        type="button"
        onClick={onClearAllFilters}
        className="w-full py-3 px-4 rounded-xl bg-[#ef4444] hover:bg-[#dc2626] active:scale-[0.98] text-white text-xs font-black shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2"
      >
        <X className="w-4 h-4" />
        <span>Clear All Filters</span>
      </button>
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
    <div className="py-8 bg-[#f5f9f9] min-h-[calc(100vh-200px)]">
      <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-slate-400 mb-3">
          <button
            type="button"
            onClick={() => onNavigatePage('home', '/')}
            className="hover:text-[#008080] transition-colors cursor-pointer"
          >
            Home
          </button>
          <span>/</span>
          <span className="text-[#008080] font-semibold">Verified Sellers Directory</span>
        </div>

        {/* Hero banner */}
        <div className="bg-gradient-to-r from-teal-950 via-slate-900 to-[#008080] rounded-3xl p-6 sm:p-10 text-white shadow-lg mb-8">
          <div className="max-w-2xl">
            <span className="px-3 py-1 rounded-full bg-teal-500/20 text-teal-300 text-xs font-bold uppercase tracking-wider mb-3 inline-block border border-teal-400/30">
              Verified Merchant Network
            </span>
            <h1 className="text-2xl sm:text-4xl font-extrabold font-display tracking-tight text-white leading-tight">
              Top Marketplace Vendors & Importers
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-slate-200 leading-relaxed">
              Every merchant on AR Market BD undergoes background vetting, verified business licensing, trade registration, and strict quality compliance before dispatching goods.
            </p>
          </div>
        </div>

        {/* Grid of Sellers or Empty State */}
        {loading ? (
          <div className="py-20 text-center text-xs text-slate-400">Loading directory...</div>
        ) : sellersList.length === 0 ? (
          <div className="py-24 text-center bg-white rounded-3xl border border-slate-200/80 shadow-xs">
            <Store className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800">No Approved Sellers Found</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              There are currently no active approved merchants in the directory.
            </p>
          </div>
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
              <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-2xs">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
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

                  <div className="relative flex-1 max-w-xs">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search seller store or category..."
                      aria-label="Search sellers"
                      className="w-full pl-8 pr-7 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-[#008080]"
                    />
                    {searchTerm && (
                      <button
                        type="button"
                        onClick={() => setSearchTerm('')}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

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

                <div className="flex flex-wrap items-center gap-3 ml-auto">
                  <span className="text-slate-500 font-medium tabular-nums">
                    <strong className="text-slate-900">{filteredSellers.length}</strong> sellers found
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-400 font-medium hidden sm:inline">Sort by:</span>
                    <div className="relative">
                      <select
                        aria-label="Sort sellers"
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as SellerSortBy)}
                        className="appearance-none pl-3 pr-8 py-1.5 sm:py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:border-[#008080] cursor-pointer text-xs"
                      >
                        <option value="featured">Featured Merchants</option>
                        <option value="rating">Highest Rated</option>
                        <option value="reviews">Most Reviews</option>
                        <option value="products">Most Products</option>
                        <option value="sales">Most Sales</option>
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>
              </div>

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
                        onClick={() => setSelectedCategory('')}
                        className="hover:text-rose-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                  {selectedCountry && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-teal-50 border border-teal-200 text-[#008080]">
                      <span>Country: {selectedCountry}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCountry('');
                          setSelectedDistrict('');
                          setSelectedThana('');
                        }}
                        className="hover:text-rose-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                  {selectedDistrict && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-teal-50 border border-teal-200 text-[#008080]">
                      <span>District: {selectedDistrict}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDistrict('');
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
                  {selectedVendorType !== 'all' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-teal-50 border border-teal-200 text-[#008080]">
                      <span>Vendor Type: {selectedVendorType}</span>
                      <button
                        type="button"
                        onClick={() => setSelectedVendorType('all')}
                        className="hover:text-rose-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                </div>
              )}

              {/* Filtered Grid or Filtered Empty State */}
              {filteredSellers.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center flex flex-col items-center justify-center">
                  <Store className="w-12 h-12 text-slate-300 mb-3" />
                  <h3 className="text-base font-bold text-slate-800">
                    No sellers match your filters
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm">
                    Try clearing some filter criteria or selecting a different seller level to view matching merchants.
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                    {paginatedSellers.map((seller) => (
                      <SellerProfileCard
                        key={seller.id}
                        seller={seller}
                        onViewProfile={handleViewProfile}
                      />
                    ))}
                  </div>
                  <div className="mt-8 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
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
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Mobile Filter Drawer */}
      {isMobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            onClick={() => setIsMobileDrawerOpen(false)}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
          />
          <div className="relative w-[85vw] max-w-xs h-full bg-[#f5f9f9] shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-200">
            <div className="p-4 bg-white border-b border-slate-200/90 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-[#008080]" />
                <h2 className="font-extrabold text-sm text-slate-900 font-display">
                  Filter Sellers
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

            <div className="p-3.5 bg-white border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                className="w-full py-2.5 px-4 bg-[#008080] hover:bg-[#006666] text-white text-xs font-extrabold rounded-xl shadow-sm text-center cursor-pointer"
              >
                Show {filteredSellers.length} Results
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
