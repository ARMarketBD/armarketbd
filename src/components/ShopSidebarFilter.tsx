import React, { useState, useEffect, useMemo } from 'react';
import { Star, X, ChevronDown, Check, Layers, MapPin } from 'lucide-react';
import { ProductSegment } from '../types/marketplace';
import { brandService } from '../services/brandService';
import { categoryService, CategoryItem } from '../services/categoryService';
import { BRANDS } from '../data/mockData';
import { mergeAndSortBrands, RankedBrand } from '../utils/brandRanking';
import {
  usePublicLocations,
  resolveDistrictsForCountryName,
  resolveActiveThanasForDistrict,
} from '../services/locationService';
import {
  SELLER_LEVEL_OPTIONS,
  SellerLevelFilterValue,
} from '../utils/sellerLevelFilter';

export interface ShopSidebarFilterProps {
  pageKey?: 'shop' | 'retail' | 'wholesale' | 'import';
  selectedCategory: string | null;
  onSelectCategory: (cat: string | null) => void;
  priceMin: number;
  priceMax: number;
  onApplyPriceFilter: (min: number, max: number) => void;
  selectedBrand: string;
  onSelectBrand: (brand: string) => void;
  selectedCountry: string;
  onSelectCountry: (country: string) => void;
  selectedCity?: string;
  onSelectCity?: (city: string) => void;
  selectedThana?: string;
  onSelectThana?: (thana: string) => void;
  minRating: number | null;
  onSelectRating: (rating: number | null) => void;
  selectedVendorType?: 'all' | ProductSegment;
  onSelectVendorType?: (type: 'all' | ProductSegment) => void;
  selectedSellerLevel?: SellerLevelFilterValue;
  onSelectSellerLevel?: (level: SellerLevelFilterValue) => void;
  onClearAllFilters: () => void;
  categoryCounts: Record<string, number>;
  totalProductsCount: number;
  hideVendorType?: boolean;
}

export const ShopSidebarFilter: React.FC<ShopSidebarFilterProps> = ({
  pageKey = 'shop',
  selectedCategory,
  onSelectCategory,
  priceMin,
  priceMax,
  onApplyPriceFilter,
  selectedBrand,
  onSelectBrand,
  selectedCountry,
  onSelectCountry,
  selectedCity = '',
  onSelectCity = () => {},
  selectedThana = '',
  onSelectThana,
  minRating,
  onSelectRating,
  selectedVendorType = 'all',
  onSelectVendorType = () => {},
  selectedSellerLevel = 'all',
  onSelectSellerLevel = () => {},
  onClearAllFilters,
  categoryCounts,
  totalProductsCount,
  hideVendorType = false,
}) => {
  // Local input state for Min and Max price boxes
  const [localMin, setLocalMin] = useState<string>(priceMin.toString());
  const [localMax, setLocalMax] = useState<string>(priceMax.toString());

  // Slider percentage calculation for dual handle visual
  const [sliderMin, setSliderMin] = useState<number>(priceMin);
  const [sliderMax, setSliderMax] = useState<number>(priceMax);
  const maxPossiblePrice = 10000;

  // Live Categories State synced with Admin Panel & API
  const [categories, setCategories] = useState<CategoryItem[]>(() => {
    return categoryService.getCategories().filter((c) => c.is_active !== false);
  });

  // Live Brands State synced with Admin Panel & Canonical Brands
  const [brands, setBrands] = useState<RankedBrand[]>(() => {
    return mergeAndSortBrands([], brandService.getBrands(), BRANDS);
  });

  // Real-time synchronization with Admin Dashboard & background API updates
  useEffect(() => {
    const handleCategorySync = () => {
      const live = categoryService.getCategories().filter((c) => c.is_active !== false);
      setCategories(live);
    };

    const handleBrandSync = () => {
      const live = mergeAndSortBrands([], brandService.getBrands(), BRANDS);
      setBrands(live);
    };

    window.addEventListener('armarket_categories_updated', handleCategorySync);
    window.addEventListener('armarket_brands_updated', handleBrandSync);

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'armarket_categories_v1') handleCategorySync();
      if (e.key === 'armarket_brands_v2' || e.key === 'armarket_brands_v1') handleBrandSync();
    };
    window.addEventListener('storage', handleStorageChange);

    // Initial check against public sync endpoints
    fetch('/api/categories')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.categories)) {
          // Keep category list fresh
          handleCategorySync();
        }
      })
      .catch(() => {});

    return () => {
      window.removeEventListener('armarket_categories_updated', handleCategorySync);
      window.removeEventListener('armarket_brands_updated', handleBrandSync);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  const { locations } = usePublicLocations();
  const locationDisplay = locations.displaySettings?.[pageKey] || {
    page_key: pageKey,
    label: pageKey,
    show_country: true,
    show_district: true,
    show_thana: false,
  };
  const showCountry = locationDisplay.show_country !== false;
  const showDistrict = locationDisplay.show_district !== false;
  const showThana = Boolean(locationDisplay.show_thana) && Boolean(onSelectThana);

  // Cascading Districts & Thanas dynamically derived from Central Location DB
  const availableCountries = locations.countries;
  const availableDistricts = useMemo(() => {
    if (selectedCountry) {
      return resolveDistrictsForCountryName(locations, selectedCountry);
    }
    return !showCountry ? locations.districts : [];
  }, [locations, selectedCountry, showCountry]);

  const availableThanas = useMemo(() => {
    if (!showThana || !selectedCity) return [];
    return resolveActiveThanasForDistrict(locations, selectedCity);
  }, [locations, showThana, selectedCity]);

  useEffect(() => {
    setLocalMin(priceMin.toString());
    setLocalMax(priceMax.toString());
    setSliderMin(priceMin);
    setSliderMax(priceMax);
  }, [priceMin, priceMax]);

  // Real-time slider drag handlers
  const handleMinSlider = (val: number) => {
    const clampedVal = Math.min(val, sliderMax - 50);
    setSliderMin(clampedVal);
    setLocalMin(clampedVal.toString());
    onApplyPriceFilter(clampedVal, sliderMax);
  };

  const handleMaxSlider = (val: number) => {
    const clampedVal = Math.max(val, sliderMin + 50);
    setSliderMax(clampedVal);
    setLocalMax(clampedVal.toString());
    onApplyPriceFilter(sliderMin, clampedVal);
  };

  const handleMinInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const valStr = e.target.value;
    setLocalMin(valStr);
    const parsed = parseInt(valStr, 10);
    if (!isNaN(parsed) && parsed >= 0) {
      const clamped = Math.min(parsed, sliderMax - 50);
      setSliderMin(clamped);
      onApplyPriceFilter(clamped, sliderMax);
    }
  };

  const handleMaxInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const valStr = e.target.value;
    setLocalMax(valStr);
    const parsed = parseInt(valStr, 10);
    if (!isNaN(parsed) && parsed <= maxPossiblePrice) {
      const clamped = Math.max(parsed, sliderMin + 50);
      setSliderMax(clamped);
      onApplyPriceFilter(sliderMin, clamped);
    }
  };

  const handleApplyPrice = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const minVal = Math.max(0, parseInt(localMin, 10) || 0);
    const maxVal = Math.max(minVal, parseInt(localMax, 10) || maxPossiblePrice);
    setSliderMin(minVal);
    setSliderMax(maxVal);
    onApplyPriceFilter(minVal, maxVal);
  };

  const minPercent = Math.min(100, Math.max(0, (sliderMin / maxPossiblePrice) * 100));
  const maxPercent = Math.min(100, Math.max(0, (sliderMax / maxPossiblePrice) * 100));

  return (
    <div className="w-full space-y-3.5 select-none text-slate-800">
      {/* ========================================================================= */}
      {/* 1. DYNAMIC CATEGORIES DROPDOWN BLOCK (Live Synced with Admin Panel)      */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 sm:p-4.5">
        <div className="border-b border-teal-50/80 pb-2.5 mb-3 flex items-center justify-between">
          <h3 className="font-extrabold text-sm sm:text-[15px] text-slate-900 font-display flex items-center gap-1.5">
            <span>Categories</span>
          </h3>
          {selectedCategory && (
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className="text-[10px] text-[#008080] font-bold hover:underline cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {/* Dynamic Category Dropdown Menu */}
        <div className="relative">
          <select
            value={selectedCategory || ''}
            onChange={(e) => onSelectCategory(e.target.value ? e.target.value : null)}
            className="w-full appearance-none px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]/30 cursor-pointer pr-9 transition-colors"
          >
            <option value="">All Categories ({totalProductsCount})</option>
            {categories.map((cat) => {
              const count =
                categoryCounts[cat.name] !== undefined
                  ? categoryCounts[cat.name]
                  : categoryCounts[cat.slug] !== undefined
                  ? categoryCounts[cat.slug]
                  : cat.itemCount || 0;
              return (
                <option key={cat.id || cat.slug || cat.name} value={cat.name}>
                  {cat.name} ({count})
                </option>
              );
            })}
          </select>
          <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        {/* Selected Category Pill */}
        {selectedCategory && (
          <div className="mt-2.5 flex items-center justify-between px-2.5 py-1.5 bg-teal-50/80 border border-teal-200/80 rounded-lg text-xs">
            <span className="font-bold text-[#008080] truncate">
              {selectedCategory}
            </span>
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className="text-teal-700 hover:text-rose-600 transition-colors ml-1 cursor-pointer shrink-0"
              title="Remove category filter"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 2. PRICE RANGE FILTER BLOCK                                               */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 sm:p-4.5">
        <div className="border-b border-teal-50/80 pb-2.5 mb-3.5">
          <h3 className="font-extrabold text-sm sm:text-[15px] text-slate-900 font-display">
            Price Range
          </h3>
        </div>

        {/* Interactive Dual-Range Slider Track & Draggable Handles matching screenshot */}
        <div className="relative py-3 px-1 mb-2">
          {/* Base Background Bar */}
          <div className="h-1.5 w-full bg-slate-200 rounded-full relative">
            {/* Active Teal Track between min and max */}
            <div
              className="absolute top-0 bottom-0 bg-[#008080] rounded-full transition-all"
              style={{
                left: `${minPercent}%`,
                width: `${Math.max(2, maxPercent - minPercent)}%`,
              }}
            />
          </div>

          {/* Min Handle Range Input */}
          <input
            type="range"
            min="0"
            max={maxPossiblePrice}
            step="50"
            value={sliderMin}
            onChange={(e) => handleMinSlider(Number(e.target.value))}
            className={`absolute inset-0 w-full h-full appearance-none bg-transparent pointer-events-none cursor-pointer ${
              sliderMin > maxPossiblePrice - 1000 ? 'z-30' : 'z-20'
            }
              [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none
              [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full
              [&::-webkit-slider-thumb]:bg-[#008080] [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white
              [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:active:cursor-grabbing
              [&::-webkit-slider-thumb]:hover:scale-110 [&::-webkit-slider-thumb]:transition-transform
              [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5
              [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-[#008080] [&::-moz-range-thumb]:border-2
              [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:shadow-md [&::-moz-range-thumb]:cursor-grab`}
            title={`Min Price: ৳${sliderMin}`}
          />

          {/* Max Handle Range Input */}
          <input
            type="range"
            min="0"
            max={maxPossiblePrice}
            step="50"
            value={sliderMax}
            onChange={(e) => handleMaxSlider(Number(e.target.value))}
            className="absolute inset-0 w-full h-full appearance-none bg-transparent pointer-events-none z-20 cursor-pointer
              [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none
              [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full
              [&::-webkit-slider-thumb]:bg-[#008080] [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white
              [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:active:cursor-grabbing
              [&::-webkit-slider-thumb]:hover:scale-110 [&::-webkit-slider-thumb]:transition-transform
              [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5
              [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-[#008080] [&::-moz-range-thumb]:border-2
              [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:shadow-md [&::-moz-range-thumb]:cursor-grab"
            title={`Max Price: ৳${sliderMax}`}
          />
        </div>

        {/* Min / Max Input Fields */}
        <form onSubmit={handleApplyPrice} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] font-semibold text-slate-400 mb-1">
                Min
              </label>
              <input
                type="number"
                min="0"
                max={maxPossiblePrice}
                value={localMin}
                onChange={handleMinInputChange}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-mono font-bold text-slate-800 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
                placeholder="0"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-400 mb-1">
                Max
              </label>
              <input
                type="number"
                min="0"
                max={maxPossiblePrice}
                value={localMax}
                onChange={handleMaxInputChange}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-mono font-bold text-slate-800 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
                placeholder="10000"
              />
            </div>
          </div>

          {/* Teal Apply Filter Button */}
          <button
            type="submit"
            className="w-full py-2 px-4 rounded-xl bg-[#008080] hover:bg-[#006666] active:scale-[0.98] text-white text-xs font-extrabold shadow-sm transition-all cursor-pointer text-center"
          >
            Apply Filter
          </button>
        </form>
      </div>

      {/* ========================================================================= */}
      {/* 3. BRANDS FILTER BLOCK (Live Synced with Admin Panel)                      */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 sm:p-4.5">
        <div className="border-b border-teal-50/80 pb-2.5 mb-3 flex items-center justify-between">
          <h3 className="font-extrabold text-sm sm:text-[15px] text-slate-900 font-display">
            Brands
          </h3>
          {selectedBrand && (
            <button
              type="button"
              onClick={() => onSelectBrand('')}
              className="text-[10px] text-[#008080] font-bold hover:underline cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {/* All Brands Dropdown Menu */}
        <div className="relative">
          <select
            value={selectedBrand}
            onChange={(e) => onSelectBrand(e.target.value)}
            className="w-full appearance-none px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]/30 cursor-pointer pr-9 transition-colors"
          >
            <option value="">All Brands</option>
            {selectedBrand &&
              !brands.some((b) => b.name.toLowerCase() === selectedBrand.toLowerCase()) && (
                <option value={selectedBrand}>{selectedBrand}</option>
              )}
            {brands.map((brand) => (
              <option key={brand.id} value={brand.name}>
                {brand.name}
              </option>
            ))}
          </select>
          <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 4. SUPPLIER LOCATION & CASCADING DISTRICT FILTER BLOCK (Central DB)       */}
      {/* ========================================================================= */}
      {(showCountry || showDistrict || showThana) && (
        <div
          data-testid="sidebar-location-filter"
          className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 sm:p-4.5"
        >
          <div className="border-b border-teal-50/80 pb-2.5 mb-2.5 flex items-center justify-between">
            <h3 className="font-extrabold text-sm sm:text-[15px] text-slate-900 font-display">
              Supplier Location
            </h3>
            {(selectedCountry || selectedCity || selectedThana) && (
              <button
                type="button"
                onClick={() => {
                  onSelectCountry('');
                  onSelectCity('');
                  onSelectThana?.('');
                }}
                className="text-[10px] text-[#008080] font-bold hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {/* Step 1: Select Country */}
          {showCountry && (
            <div className="mb-3">
              <label className="block text-[11px] font-bold text-slate-500 mb-1.5">
                Select Country
              </label>
              <div className="relative">
                <select
                  aria-label="Filter by country"
                  value={selectedCountry}
                  onChange={(e) => {
                    const nextCountry = e.target.value;
                    onSelectCountry(nextCountry);
                    onSelectCity(''); // Reset cascading district when country changes
                    onSelectThana?.('');
                  }}
                  className="w-full appearance-none px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]/30 cursor-pointer pr-9 transition-colors"
                >
                  <option value="">Choose a country</option>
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

          {/* Step 2: Cascading Select District */}
          {showDistrict && (!showCountry || (selectedCountry && availableDistricts.length > 0)) && (
            <div className={showCountry ? 'pt-2 border-t border-slate-100 animate-in fade-in slide-in-from-top-1 duration-200' : ''}>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-[11px] font-bold text-slate-600 flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#008080]" />
                  <span>
                    {selectedCountry ? `Select District (${selectedCountry})` : 'Select District'}
                  </span>
                </label>
                {selectedCity && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCity('');
                      onSelectThana?.('');
                    }}
                    className="text-[10px] text-slate-400 hover:text-rose-500 font-semibold cursor-pointer"
                  >
                    All Districts
                  </button>
                )}
              </div>
              <div className="relative">
                <select
                  aria-label="Filter by district"
                  value={selectedCity || ''}
                  onChange={(e) => {
                    onSelectCity(e.target.value);
                    onSelectThana?.('');
                  }}
                  className={`w-full appearance-none px-3.5 py-2.5 bg-slate-50 border rounded-xl text-xs font-bold cursor-pointer pr-9 transition-colors focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]/30 ${
                    selectedCity
                      ? 'border-[#008080] text-[#008080] bg-teal-50/40 ring-1 ring-[#008080]/20'
                      : 'border-slate-200 text-slate-700'
                  }`}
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
              <p className="mt-1.5 text-[10px] text-slate-400 leading-tight">
                {selectedCity
                  ? `Filtering suppliers located strictly in ${selectedCity}${selectedCountry ? `, ${selectedCountry}` : ''}`
                  : selectedCountry
                  ? `Showing verified suppliers across all districts in ${selectedCountry}`
                  : 'Showing verified suppliers across active districts'}
              </p>
            </div>
          )}

          {/* Step 3: Optional Thana (Enabled only when Location Display Settings turns Thana ON) */}
          {showThana && selectedCity && availableThanas.length > 0 && (
            <div className="pt-2.5 mt-2.5 border-t border-slate-100 animate-in fade-in slide-in-from-top-1 duration-200">
              <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                Select Thana ({selectedCity})
              </label>
              <div className="relative">
                <select
                  aria-label="Filter by thana"
                  value={selectedThana || ''}
                  onChange={(e) => onSelectThana?.(e.target.value)}
                  className="w-full appearance-none px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:border-[#008080] cursor-pointer pr-9"
                >
                  <option value="">All Thanas in {selectedCity}</option>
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

      {/* ========================================================================= */}
      {/* 5. RATING FILTER BLOCK                                                    */}
      {/* ========================================================================= */}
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
          {/* 5 Stars */}
          <div
            onClick={() => onSelectRating(minRating === 5 ? null : 5)}
            className="flex items-center gap-2.5 group cursor-pointer py-0.5"
          >
            <div
              className={`w-4 h-4 rounded-full border-2 transition-all flex items-center justify-center shrink-0 ${
                minRating === 5
                  ? 'border-[#008080] bg-white ring-2 ring-[#008080]/20'
                  : 'border-teal-700/60 group-hover:border-[#008080]'
              }`}
            >
              {minRating === 5 && (
                <div className="w-2 h-2 rounded-full bg-[#008080]" />
              )}
            </div>
            <div className="flex items-center gap-0.5 text-amber-400">
              <Star className="w-3.5 h-3.5 fill-amber-400" />
              <Star className="w-3.5 h-3.5 fill-amber-400" />
              <Star className="w-3.5 h-3.5 fill-amber-400" />
              <Star className="w-3.5 h-3.5 fill-amber-400" />
              <Star className="w-3.5 h-3.5 fill-amber-400" />
            </div>
          </div>

          {/* 4 Stars & Up */}
          <div
            onClick={() => onSelectRating(minRating === 4 ? null : 4)}
            className="flex items-center gap-2.5 group cursor-pointer py-0.5"
          >
            <div
              className={`w-4 h-4 rounded-full border-2 transition-all flex items-center justify-center shrink-0 ${
                minRating === 4
                  ? 'border-[#008080] bg-white ring-2 ring-[#008080]/20'
                  : 'border-teal-700/60 group-hover:border-[#008080]'
              }`}
            >
              {minRating === 4 && (
                <div className="w-2 h-2 rounded-full bg-[#008080]" />
              )}
            </div>
            <div className="flex items-center gap-1">
              <div className="flex items-center gap-0.5 text-amber-400">
                <Star className="w-3.5 h-3.5 fill-amber-400" />
                <Star className="w-3.5 h-3.5 fill-amber-400" />
                <Star className="w-3.5 h-3.5 fill-amber-400" />
                <Star className="w-3.5 h-3.5 fill-amber-400" />
                <Star className="w-3.5 h-3.5 text-slate-200 fill-slate-200" />
              </div>
              <span className="text-[11px] font-semibold text-slate-500">
                & Up
              </span>
            </div>
          </div>

          {/* 3 Stars & Up */}
          <div
            onClick={() => onSelectRating(minRating === 3 ? null : 3)}
            className="flex items-center gap-2.5 group cursor-pointer py-0.5"
          >
            <div
              className={`w-4 h-4 rounded-full border-2 transition-all flex items-center justify-center shrink-0 ${
                minRating === 3
                  ? 'border-[#008080] bg-white ring-2 ring-[#008080]/20'
                  : 'border-teal-700/60 group-hover:border-[#008080]'
              }`}
            >
              {minRating === 3 && (
                <div className="w-2 h-2 rounded-full bg-[#008080]" />
              )}
            </div>
            <div className="flex items-center gap-1">
              <div className="flex items-center gap-0.5 text-amber-400">
                <Star className="w-3.5 h-3.5 fill-amber-400" />
                <Star className="w-3.5 h-3.5 fill-amber-400" />
                <Star className="w-3.5 h-3.5 fill-amber-400" />
                <Star className="w-3.5 h-3.5 text-slate-200 fill-slate-200" />
                <Star className="w-3.5 h-3.5 text-slate-200 fill-slate-200" />
              </div>
              <span className="text-[11px] font-semibold text-slate-500">
                & Up
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 6. SELLER LEVEL FILTER BLOCK (Bronze, Silver, Gold)                       */}
      {/* ========================================================================= */}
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
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 7. VENDOR TYPE FILTER BLOCK                                               */}
      {/* ========================================================================= */}
      {!hideVendorType && (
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
            {(['retail', 'wholesale', 'import'] as ProductSegment[]).map((type) => {
              const isSelected = selectedVendorType === type;
              const label =
                type === 'retail'
                  ? 'Retail'
                  : type === 'wholesale'
                  ? 'Wholesale'
                  : 'Import';

              return (
                <div
                  key={type}
                  onClick={() =>
                    onSelectVendorType(isSelected ? 'all' : type)
                  }
                  className="flex items-center gap-2.5 group cursor-pointer py-0.5"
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
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. RESET BUTTON: RED "CLEAR ALL FILTERS"                                 */}
      {/* ========================================================================= */}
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
