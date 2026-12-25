import React, { useState, useEffect, useMemo } from 'react';
import { Star, X, Check, Layers, MapPin } from 'lucide-react';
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
import { Button } from './ui/button';
import { NativeSelect, NativeSelectOption } from './ui/native-select';
import { Input } from './ui/input';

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
    <div className="w-full space-y-3.5 select-none text-foreground">
      {/* ========================================================================= */}
      {/* 1. DYNAMIC CATEGORIES DROPDOWN BLOCK (Live Synced with Admin Panel)      */}
      {/* ========================================================================= */}
      <div className="bg-card rounded-2xl border border-border shadow-2xs p-4 sm:p-4.5">
        <div className="border-b border-primary/20 pb-2.5 mb-3 flex items-center justify-between">
          <h3 className="font-extrabold text-sm sm:text-[15px] text-foreground font-display flex items-center gap-1.5">
            <span>Categories</span>
          </h3>
          {selectedCategory && (
            <Button
              type="button"
              onClick={() => onSelectCategory(null)}
              variant="link" size="sm"
            >
              Clear
            </Button>
          )}
        </div>

        {/* Dynamic Category Dropdown Menu */}
        <div className="relative">
          <NativeSelect
            value={selectedCategory || ''}
            onChange={(e) => onSelectCategory(e.target.value ? e.target.value : null)}
            className="w-full"
          >
            <NativeSelectOption value="">All Categories ({totalProductsCount})</NativeSelectOption>
            {categories.map((cat) => {
              const count =
                categoryCounts[cat.name] !== undefined
                  ? categoryCounts[cat.name]
                  : categoryCounts[cat.slug] !== undefined
                  ? categoryCounts[cat.slug]
                  : cat.itemCount || 0;
              return (
                <NativeSelectOption key={cat.id || cat.slug || cat.name} value={cat.name}>
                  {cat.name} ({count})
                </NativeSelectOption>
              );
            })}
          </NativeSelect>
        </div>

        {/* Selected Category Pill */}
        {selectedCategory && (
          <div className="mt-2.5 flex items-center justify-between px-2.5 py-1.5 bg-primary/6 border border-primary/30 rounded-lg text-xs">
            <span className="font-bold text-primary truncate">
              {selectedCategory}
            </span>
            <Button
              type="button"
              onClick={() => onSelectCategory(null)}
              variant="ghost" size="icon" aria-label="Remove category filter" className="ml-1"
              title="Remove category filter"
            >
              <X />
            </Button>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 2. PRICE RANGE FILTER BLOCK                                               */}
      {/* ========================================================================= */}
      <div className="bg-card rounded-2xl border border-border shadow-2xs p-4 sm:p-4.5">
        <div className="border-b border-primary/20 pb-2.5 mb-3.5">
          <h3 className="font-extrabold text-sm sm:text-[15px] text-foreground font-display">
            Price Range
          </h3>
        </div>

        {/* Interactive Dual-Range Slider Track & Draggable Handles matching screenshot */}
        <div className="relative py-3 px-1 mb-2">
          {/* Base Background Bar */}
          <div className="h-1.5 w-full bg-accent rounded-full relative">
            {/* Active Teal Track between min and max */}
            <div
              className="absolute top-0 bottom-0 bg-primary rounded-full transition-all"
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
              [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-primary-foreground
              [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:active:cursor-grabbing
              [&::-webkit-slider-thumb]:hover:scale-110 [&::-webkit-slider-thumb]:transition-transform
              [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5
              [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-primary [&::-moz-range-thumb]:border-2
              [&::-moz-range-thumb]:border-primary-foreground [&::-moz-range-thumb]:shadow-md [&::-moz-range-thumb]:cursor-grab`}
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
              [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-primary-foreground
              [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:active:cursor-grabbing
              [&::-webkit-slider-thumb]:hover:scale-110 [&::-webkit-slider-thumb]:transition-transform
              [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5
              [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-primary [&::-moz-range-thumb]:border-2
              [&::-moz-range-thumb]:border-primary-foreground [&::-moz-range-thumb]:shadow-md [&::-moz-range-thumb]:cursor-grab"
            title={`Max Price: ৳${sliderMax}`}
          />
        </div>

        {/* Min / Max Input Fields */}
        <form onSubmit={handleApplyPrice} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] font-semibold text-muted-foreground mb-1">
                Min
              </label>
              <Input
                type="number"
                min="0"
                max={maxPossiblePrice}
                value={localMin}
                onChange={handleMinInputChange}
                className="font-mono"
                placeholder="0"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-muted-foreground mb-1">
                Max
              </label>
              <Input
                type="number"
                min="0"
                max={maxPossiblePrice}
                value={localMax}
                onChange={handleMaxInputChange}
                className="font-mono"
                placeholder="10000"
              />
            </div>
          </div>

          {/* Teal Apply Filter Button */}
          <Button
            type="submit"
            className="w-full"
          >
            Apply Filter
          </Button>
        </form>
      </div>

      {/* ========================================================================= */}
      {/* 3. BRANDS FILTER BLOCK (Live Synced with Admin Panel)                      */}
      {/* ========================================================================= */}
      <div className="bg-card rounded-2xl border border-border shadow-2xs p-4 sm:p-4.5">
        <div className="border-b border-primary/20 pb-2.5 mb-3 flex items-center justify-between">
          <h3 className="font-extrabold text-sm sm:text-[15px] text-foreground font-display">
            Brands
          </h3>
          {selectedBrand && (
            <Button
              type="button"
              onClick={() => onSelectBrand('')}
              variant="link" size="sm"
            >
              Clear
            </Button>
          )}
        </div>

        {/* All Brands Dropdown Menu */}
        <div className="relative">
          <NativeSelect
            value={selectedBrand}
            onChange={(e) => onSelectBrand(e.target.value)}
            className="w-full"
          >
            <NativeSelectOption value="">All Brands</NativeSelectOption>
            {selectedBrand &&
              !brands.some((b) => b.name.toLowerCase() === selectedBrand.toLowerCase()) && (
                <NativeSelectOption value={selectedBrand}>{selectedBrand}</NativeSelectOption>
              )}
            {brands.map((brand) => (
              <NativeSelectOption key={brand.id} value={brand.name}>
                {brand.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 4. SUPPLIER LOCATION & CASCADING DISTRICT FILTER BLOCK (Central DB)       */}
      {/* ========================================================================= */}
      {(showCountry || showDistrict || showThana) && (
        <div
          data-testid="sidebar-location-filter"
          className="bg-card rounded-2xl border border-border shadow-2xs p-4 sm:p-4.5"
        >
          <div className="border-b border-primary/20 pb-2.5 mb-2.5 flex items-center justify-between">
            <h3 className="font-extrabold text-sm sm:text-[15px] text-foreground font-display">
              Supplier Location
            </h3>
            {(selectedCountry || selectedCity || selectedThana) && (
              <Button
                type="button"
                onClick={() => {
                  onSelectCountry('');
                  onSelectCity('');
                  onSelectThana?.('');
                }}
                variant="link" size="sm"
              >
                Clear
              </Button>
            )}
          </div>

          {/* Step 1: Select Country */}
          {showCountry && (
            <div className="mb-3">
              <label className="block text-[11px] font-bold text-muted-foreground mb-1.5">
                Select Country
              </label>
              <div className="relative">
                <NativeSelect
                  aria-label="Filter by country"
                  value={selectedCountry}
                  onChange={(e) => {
                    const nextCountry = e.target.value;
                    onSelectCountry(nextCountry);
                    onSelectCity(''); // Reset cascading district when country changes
                    onSelectThana?.('');
                  }}
                  className="w-full"
                >
                  <NativeSelectOption value="">Choose a country</NativeSelectOption>
                  {availableCountries.map((loc) => (
                    <NativeSelectOption key={loc.id} value={loc.name}>
                      {loc.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            </div>
          )}

          {/* Step 2: Cascading Select District */}
          {showDistrict && (!showCountry || (selectedCountry && availableDistricts.length > 0)) && (
            <div className={showCountry ? 'pt-2 border-t border-border animate-in fade-in slide-in-from-top-1 duration-200' : ''}>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-primary" />
                  <span>
                    {selectedCountry ? `Select District (${selectedCountry})` : 'Select District'}
                  </span>
                </label>
                {selectedCity && (
                  <Button
                    type="button"
                    onClick={() => {
                      onSelectCity('');
                      onSelectThana?.('');
                    }}
                    variant="ghost" size="sm"
                  >
                    All Districts
                  </Button>
                )}
              </div>
              <div className="relative">
                <NativeSelect
                  aria-label="Filter by district"
                  value={selectedCity || ''}
                  onChange={(e) => {
                    onSelectCity(e.target.value);
                    onSelectThana?.('');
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
              <p className="mt-1.5 text-[10px] text-muted-foreground leading-tight">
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
            <div className="pt-2.5 mt-2.5 border-t border-border animate-in fade-in slide-in-from-top-1 duration-200">
              <label className="block text-[11px] font-bold text-muted-foreground mb-1.5">
                Select Thana ({selectedCity})
              </label>
              <div className="relative">
                <NativeSelect
                  aria-label="Filter by thana"
                  value={selectedThana || ''}
                  onChange={(e) => onSelectThana?.(e.target.value)}
                  className="w-full"
                >
                  <NativeSelectOption value="">All Thanas in {selectedCity}</NativeSelectOption>
                  {availableThanas.map((thana) => (
                    <NativeSelectOption key={thana} value={thana}>
                      {thana}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. RATING FILTER BLOCK                                                    */}
      {/* ========================================================================= */}
      <div className="bg-card rounded-2xl border border-border shadow-2xs p-4 sm:p-4.5">
        <div className="border-b border-primary/20 pb-2.5 mb-3 flex items-center justify-between">
          <h3 className="font-extrabold text-sm sm:text-[15px] text-foreground font-display">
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
          {/* 5 Stars */}
          <div
            onClick={() => onSelectRating(minRating === 5 ? null : 5)}
            className="flex items-center gap-2.5 group cursor-pointer py-0.5"
          >
            <div
              className={`w-4 h-4 rounded-full border-2 transition-all flex items-center justify-center shrink-0 ${
                minRating === 5
                  ? 'border-primary bg-card ring-2 ring-ring/20'
                  : 'border-primary/60 group-hover:border-primary'
              }`}
            >
              {minRating === 5 && (
                <div className="w-2 h-2 rounded-full bg-primary" />
              )}
            </div>
            <div className="flex items-center gap-0.5 text-rating">
              <Star className="w-3.5 h-3.5 fill-rating" />
              <Star className="w-3.5 h-3.5 fill-rating" />
              <Star className="w-3.5 h-3.5 fill-rating" />
              <Star className="w-3.5 h-3.5 fill-rating" />
              <Star className="w-3.5 h-3.5 fill-rating" />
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
                  ? 'border-primary bg-card ring-2 ring-ring/20'
                  : 'border-primary/60 group-hover:border-primary'
              }`}
            >
              {minRating === 4 && (
                <div className="w-2 h-2 rounded-full bg-primary" />
              )}
            </div>
            <div className="flex items-center gap-1">
              <div className="flex items-center gap-0.5 text-rating">
                <Star className="w-3.5 h-3.5 fill-rating" />
                <Star className="w-3.5 h-3.5 fill-rating" />
                <Star className="w-3.5 h-3.5 fill-rating" />
                <Star className="w-3.5 h-3.5 fill-rating" />
                <Star className="w-3.5 h-3.5 text-muted-foreground fill-muted-foreground" />
              </div>
              <span className="text-[11px] font-semibold text-muted-foreground">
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
                  ? 'border-primary bg-card ring-2 ring-ring/20'
                  : 'border-primary/60 group-hover:border-primary'
              }`}
            >
              {minRating === 3 && (
                <div className="w-2 h-2 rounded-full bg-primary" />
              )}
            </div>
            <div className="flex items-center gap-1">
              <div className="flex items-center gap-0.5 text-rating">
                <Star className="w-3.5 h-3.5 fill-rating" />
                <Star className="w-3.5 h-3.5 fill-rating" />
                <Star className="w-3.5 h-3.5 fill-rating" />
                <Star className="w-3.5 h-3.5 text-muted-foreground fill-muted-foreground" />
                <Star className="w-3.5 h-3.5 text-muted-foreground fill-muted-foreground" />
              </div>
              <span className="text-[11px] font-semibold text-muted-foreground">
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
        className="bg-card rounded-2xl border border-border shadow-2xs p-4 sm:p-4.5"
      >
        <div className="border-b border-primary/20 pb-2.5 mb-3 flex items-center justify-between">
          <h3 className="font-extrabold text-sm sm:text-[15px] text-foreground font-display">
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
              <button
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
                      ? 'font-extrabold text-primary'
                      : 'font-semibold text-foreground group-hover:text-foreground'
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
        <div className="bg-card rounded-2xl border border-border shadow-2xs p-4 sm:p-4.5">
          <div className="border-b border-primary/20 pb-2.5 mb-3 flex items-center justify-between">
            <h3 className="font-extrabold text-sm sm:text-[15px] text-foreground font-display">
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
                        ? 'font-extrabold text-primary'
                        : 'font-semibold text-foreground group-hover:text-foreground'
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
