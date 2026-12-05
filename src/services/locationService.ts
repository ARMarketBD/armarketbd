import { useState, useEffect, useCallback } from 'react';
import { secureFetch } from './authApi';
import { SUPPLIER_LOCATIONS } from '../data/locationData';
import {
  INITIAL_DISTRICTS,
  DISTRICT_THANAS_MAP,
  getThanasForDistrict,
} from './deliverySettings';
import { IMPORT_ORIGIN_COUNTRIES } from '../utils/importShipping';
import { Product, Seller } from '../types/marketplace';

export type LocationPageKey =
  | 'shop'
  | 'retail'
  | 'wholesale'
  | 'import'
  | 'sellers'
  | 'checkout'
  | 'importer_form';

export interface LocationCountry {
  id: string;
  name: string;
  code: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
  districts_count?: number;
  active_districts_count?: number;
}

export interface LocationDistrict {
  id: string;
  country_id: string;
  country_name?: string;
  country_code?: string;
  name: string;
  bn_name?: string;
  division?: string;
  is_inside_dhaka?: boolean;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
  thanas_count?: number;
  active_thanas_count?: number;
  base_charge?: number | null;
  is_charge_configured?: boolean;
}

export interface LocationThana {
  id: string;
  district_id: string;
  district_name?: string;
  country_id?: string;
  country_name?: string;
  name: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface LocationDisplaySettingRow {
  page_key: LocationPageKey;
  label: string;
  show_country: boolean;
  show_district: boolean;
  show_thana: boolean;
  updated_at?: string;
}

export interface PublicLocationsPayload {
  countries: LocationCountry[];
  districts: LocationDistrict[];
  districtsByCountryId: Record<string, LocationDistrict[]>;
  districtsByCountryName: Record<string, LocationDistrict[]>;
  thanasByDistrictId: Record<string, LocationThana[]>;
  thanasByDistrictName: Record<string, string[]>;
  displaySettings: Record<LocationPageKey, LocationDisplaySettingRow>;
  displaySettingsList: LocationDisplaySettingRow[];
  bdDistricts: LocationDistrict[];
}

export const DEFAULT_DISPLAY_SETTINGS_MAP: Record<LocationPageKey, LocationDisplaySettingRow> = {
  shop: { page_key: 'shop', label: 'Shop Page', show_country: true, show_district: true, show_thana: false },
  retail: { page_key: 'retail', label: 'Retail Page', show_country: true, show_district: true, show_thana: false },
  wholesale: { page_key: 'wholesale', label: 'Wholesale Page', show_country: true, show_district: true, show_thana: false },
  import: { page_key: 'import', label: 'Import Page', show_country: true, show_district: true, show_thana: false },
  sellers: { page_key: 'sellers', label: 'Sellers Directory', show_country: true, show_district: true, show_thana: false },
  checkout: { page_key: 'checkout', label: 'Checkout Page', show_country: false, show_district: true, show_thana: true },
  importer_form: {
    page_key: 'importer_form',
    label: 'Importer Product Add Form',
    show_country: true,
    show_district: false,
    show_thana: false,
  },
};

function buildFallbackPublicPayload(): PublicLocationsPayload {
  const countriesMap = new Map<string, LocationCountry>();
  countriesMap.set('bd', { id: 'bd', name: 'Bangladesh', code: 'BD', is_active: true });

  for (const loc of SUPPLIER_LOCATIONS) {
    if (loc.code.toUpperCase() === 'BD') continue;
    const id = loc.code.toLowerCase();
    countriesMap.set(id, { id, name: loc.country, code: loc.code.toUpperCase(), is_active: true });
  }
  for (const cName of IMPORT_ORIGIN_COUNTRIES) {
    const exists = Array.from(countriesMap.values()).some(
      (c) =>
        c.name.toLowerCase() === cName.toLowerCase() ||
        (cName === 'USA' && c.code === 'US') ||
        (cName === 'UK' && c.code === 'UK')
    );
    if (!exists) {
      const code = cName.slice(0, 2).toUpperCase();
      countriesMap.set(cName.toLowerCase(), {
        id: cName.toLowerCase(),
        name: cName,
        code,
        is_active: true,
      });
    }
  }

  const countries = Array.from(countriesMap.values());
  const districts: LocationDistrict[] = [];
  const districtsByCountryId: Record<string, LocationDistrict[]> = {};
  const districtsByCountryName: Record<string, LocationDistrict[]> = {};

  for (const d of INITIAL_DISTRICTS) {
    const distObj: LocationDistrict = {
      id: d.id,
      country_id: 'bd',
      country_name: 'Bangladesh',
      country_code: 'BD',
      name: d.name,
      bn_name: d.bn_name,
      division: d.division,
      is_inside_dhaka: d.is_inside_dhaka,
      is_active: true,
      base_charge: d.base_charge,
      is_charge_configured: true,
    };
    districts.push(distObj);
    if (!districtsByCountryId['bd']) districtsByCountryId['bd'] = [];
    districtsByCountryId['bd'].push(distObj);
    if (!districtsByCountryName['Bangladesh']) districtsByCountryName['Bangladesh'] = [];
    districtsByCountryName['Bangladesh'].push(distObj);
  }

  for (const loc of SUPPLIER_LOCATIONS) {
    if (loc.code.toUpperCase() === 'BD') continue;
    const cId = loc.code.toLowerCase();
    for (const city of loc.cities) {
      const distObj: LocationDistrict = {
        id: `dist_${cId}_${city.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        country_id: cId,
        country_name: loc.country,
        country_code: loc.code.toUpperCase(),
        name: city,
        division: loc.country,
        is_active: true,
      };
      districts.push(distObj);
      if (!districtsByCountryId[cId]) districtsByCountryId[cId] = [];
      districtsByCountryId[cId].push(distObj);
      if (!districtsByCountryName[loc.country]) districtsByCountryName[loc.country] = [];
      districtsByCountryName[loc.country].push(distObj);
    }
  }

  const thanasByDistrictId: Record<string, LocationThana[]> = {};
  const thanasByDistrictName: Record<string, string[]> = {};
  for (const [dId, list] of Object.entries(DISTRICT_THANAS_MAP)) {
    const dist = districts.find((x) => x.id === dId);
    thanasByDistrictId[dId] = list.map((name) => ({
      id: `thana_${dId}_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      district_id: dId,
      district_name: dist?.name || dId,
      country_id: 'bd',
      name,
      is_active: true,
    }));
    thanasByDistrictName[dId] = [...list];
    if (dist?.name) {
      thanasByDistrictName[dist.name.toLowerCase()] = [...list];
    }
  }

  return {
    countries,
    districts,
    districtsByCountryId,
    districtsByCountryName,
    thanasByDistrictId,
    thanasByDistrictName,
    displaySettings: DEFAULT_DISPLAY_SETTINGS_MAP,
    displaySettingsList: Object.values(DEFAULT_DISPLAY_SETTINGS_MAP),
    bdDistricts: districtsByCountryId['bd'] || [],
  };
}

let cachedPublicLocations: PublicLocationsPayload | null = null;
let inflightPublicRequest: Promise<PublicLocationsPayload> | null = null;

export const LOCATION_UPDATED_EVENT = 'armarket_locations_updated';

export function notifyLocationsUpdated(): void {
  cachedPublicLocations = null;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LOCATION_UPDATED_EVENT));
  }
}

export async function fetchPublicLocations(force = false): Promise<PublicLocationsPayload> {
  if (!force && cachedPublicLocations) {
    return cachedPublicLocations;
  }
  if (!force && inflightPublicRequest) {
    return inflightPublicRequest;
  }

  inflightPublicRequest = (async () => {
    try {
      const res = await fetch('/api/locations/public');
      if (res.ok) {
        const data = await res.json();
        if (data?.success && Array.isArray(data.countries)) {
          cachedPublicLocations = {
            countries: data.countries,
            districts: data.districts || [],
            districtsByCountryId: data.districtsByCountryId || {},
            districtsByCountryName: data.districtsByCountryName || {},
            thanasByDistrictId: data.thanasByDistrictId || {},
            thanasByDistrictName: data.thanasByDistrictName || {},
            displaySettings: {
              ...DEFAULT_DISPLAY_SETTINGS_MAP,
              ...(data.displaySettings || {}),
            },
            displaySettingsList: Array.isArray(data.displaySettingsList)
              ? data.displaySettingsList
              : Object.values(DEFAULT_DISPLAY_SETTINGS_MAP),
            bdDistricts: data.bdDistricts || [],
          };
          return cachedPublicLocations;
        }
      }
    } catch {
      // Fallback to built-in seed data when offline or in isolated unit tests
    } finally {
      inflightPublicRequest = null;
    }
    return buildFallbackPublicPayload();
  })();

  return inflightPublicRequest;
}

export function usePublicLocations(): {
  locations: PublicLocationsPayload;
  loading: boolean;
  refreshLocations: () => Promise<void>;
} {
  const [locations, setLocations] = useState<PublicLocationsPayload>(
    () => cachedPublicLocations || buildFallbackPublicPayload()
  );
  const [loading, setLoading] = useState<boolean>(!cachedPublicLocations);

  const load = useCallback(async (force = false) => {
    setLoading(true);
    const data = await fetchPublicLocations(force);
    setLocations(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    load(false);
    const handleUpdate = () => {
      load(true);
    };
    if (typeof window !== 'undefined') {
      window.addEventListener(LOCATION_UPDATED_EVENT, handleUpdate);
      return () => window.removeEventListener(LOCATION_UPDATED_EVENT, handleUpdate);
    }
    return undefined;
  }, [load]);

  return {
    locations,
    loading,
    refreshLocations: () => load(true),
  };
}

export function resolveDistrictsForCountryName(
  locations: PublicLocationsPayload,
  countryName: string
): LocationDistrict[] {
  if (!countryName) return [];
  const query = countryName.trim().toLowerCase();
  const matchedCountry = locations.countries.find(
    (c) =>
      c.name.toLowerCase() === query ||
      c.code.toLowerCase() === query ||
      c.id.toLowerCase() === query ||
      (query === 'usa' && (c.code === 'US' || c.name.toLowerCase() === 'united states')) ||
      (query === 'united states' && (c.code === 'US' || c.name.toLowerCase() === 'usa')) ||
      (query === 'uk' && (c.code === 'UK' || c.name.toLowerCase() === 'united kingdom')) ||
      (query === 'united kingdom' && (c.code === 'UK' || c.name.toLowerCase() === 'uk'))
  );
  if (matchedCountry && locations.districtsByCountryId[matchedCountry.id]) {
    return locations.districtsByCountryId[matchedCountry.id];
  }
  const directByName = Object.entries(locations.districtsByCountryName).find(
    ([name]) => name.toLowerCase() === query
  );
  return directByName ? directByName[1] : [];
}

export function resolveActiveThanasForDistrict(
  locations: PublicLocationsPayload,
  districtNameOrId: string,
  overrideMap?: Record<string, string[]>
): string[] {
  const key = String(districtNameOrId || '').trim().toLowerCase();
  if (!key) return [];
  if (overrideMap) {
    if (overrideMap[key]) return overrideMap[key];
    const distMatch = locations.bdDistricts.find(
      (d) => d.name.toLowerCase() === key || d.id.toLowerCase() === key
    );
    if (distMatch) {
      if (overrideMap[distMatch.id.toLowerCase()]) return overrideMap[distMatch.id.toLowerCase()];
      if (overrideMap[distMatch.name.toLowerCase()]) return overrideMap[distMatch.name.toLowerCase()];
    }
    return [];
  }
  if (locations.thanasByDistrictName[key]) {
    return locations.thanasByDistrictName[key];
  }
  const matchedDist = locations.districts.find(
    (d) => d.name.toLowerCase() === key || d.id.toLowerCase() === key
  );
  if (matchedDist) {
    const byId = locations.thanasByDistrictId[matchedDist.id];
    if (byId && byId.length > 0) return byId.map((t) => t.name);
    if (locations.thanasByDistrictName[matchedDist.name.toLowerCase()]) {
      return locations.thanasByDistrictName[matchedDist.name.toLowerCase()];
    }
    return [];
  }
  return getThanasForDistrict(districtNameOrId);
}

function normalizeCountryTokens(country: string): string[] {
  const q = country.trim().toLowerCase();
  const tokens = [q];
  if (q === 'united states' || q === 'usa' || q === 'us') {
    tokens.push('united states', 'usa', 'us');
  }
  if (q === 'united kingdom' || q === 'uk' || q === 'gb') {
    tokens.push('united kingdom', 'uk', 'gb');
  }
  if (q === 'bangladesh' || q === 'bd') {
    tokens.push('bangladesh', 'bd');
  }
  return Array.from(new Set(tokens));
}

export function doesProductMatchLocationFilter(
  p: Product & Record<string, any>,
  selectedCountry: string,
  selectedDistrict: string,
  selectedThana?: string
): boolean {
  if (selectedCountry) {
    const tokens = normalizeCountryTokens(selectedCountry);
    const origin = String(p.originCountry || p.origin_country || p.country_source || '').toLowerCase();
    const supplierCountry = String(p.supplierCountry || '').toLowerCase();
    const supplierLoc = String(p.supplier_location || p.seller?.location || '').toLowerCase();
    const desc = String(p.description || '').toLowerCase();
    const isDomestic = !origin && p.segment !== 'import';

    const matchCountry =
      tokens.some((tok) => origin.includes(tok)) ||
      tokens.some((tok) => supplierCountry === tok) ||
      tokens.some((tok) => supplierLoc.includes(tok)) ||
      (tokens.includes('bangladesh') && isDomestic) ||
      (tokens.includes('china') && p.segment === 'import' && !origin) ||
      tokens.some((tok) => desc.includes(tok));

    if (!matchCountry) return false;
  }

  if (selectedDistrict) {
    const distLower = selectedDistrict.trim().toLowerCase();
    const sellerLoc = String(p.seller?.location || '').toLowerCase();
    const supplierCity = String(p.supplierCity || '').toLowerCase();
    const supplierLoc = String(p.supplier_location || '').toLowerCase();
    const desc = String(p.description || '').toLowerCase();

    const matchDistrict =
      sellerLoc.includes(distLower) ||
      supplierCity === distLower ||
      supplierCity.includes(distLower) ||
      supplierLoc.includes(distLower) ||
      desc.includes(distLower);

    if (!matchDistrict) return false;
  }

  if (selectedThana) {
    const thanaLower = selectedThana.trim().toLowerCase();
    const sellerLoc = String(p.seller?.location || '').toLowerCase();
    const supplierLoc = String(p.supplier_location || '').toLowerCase();
    const desc = String(p.description || '').toLowerCase();

    if (
      !sellerLoc.includes(thanaLower) &&
      !supplierLoc.includes(thanaLower) &&
      !desc.includes(thanaLower)
    ) {
      return false;
    }
  }

  return true;
}

export function doesSellerMatchLocationFilter(
  seller: Seller & Record<string, any>,
  selectedCountry: string,
  selectedDistrict: string,
  locations?: PublicLocationsPayload,
  selectedThana?: string
): boolean {
  const locText = String(seller.location || seller.address || '').toLowerCase();

  if (selectedCountry) {
    const tokens = normalizeCountryTokens(selectedCountry);
    const directCountryMatch = tokens.some((tok) => locText.includes(tok));
    let districtInCountryMatch = false;
    if (!directCountryMatch && locations) {
      const countryDistricts = resolveDistrictsForCountryName(locations, selectedCountry);
      districtInCountryMatch = countryDistricts.some((d) =>
        locText.includes(d.name.toLowerCase())
      );
    }
    const implicitBangladesh =
      tokens.includes('bangladesh') && (!locText || locText === 'bangladesh');

    if (!directCountryMatch && !districtInCountryMatch && !implicitBangladesh) {
      return false;
    }
  }

  if (selectedDistrict) {
    const distLower = selectedDistrict.trim().toLowerCase();
    if (!locText.includes(distLower)) {
      return false;
    }
  }

  if (selectedThana) {
    const thanaLower = selectedThana.trim().toLowerCase();
    if (!locText.includes(thanaLower)) {
      return false;
    }
  }

  return true;
}

export function resolveOriginCountryOptions(
  countries: LocationCountry[],
  currentOriginCountry?: string
): string[] {
  const names = countries
    .filter((c) => c.is_active)
    .map((c) => c.name);
  if (names.length === 0) {
    return Array.from(
      new Set([...IMPORT_ORIGIN_COUNTRIES, currentOriginCountry || ''].filter(Boolean))
    );
  }
  const merged = [...names];
  if (
    currentOriginCountry &&
    !merged.some((n) => n.toLowerCase() === currentOriginCountry.trim().toLowerCase())
  ) {
    merged.push(currentOriginCountry);
  }
  return merged;
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.success === false) {
    throw new Error(data?.error || data?.message || 'Request failed.');
  }
  return data as T;
}

export const locationAdminApi = {
  async getCountries(): Promise<LocationCountry[]> {
    const res = await secureFetch('/api/admin/locations/countries');
    const data = await parseJsonResponse<{ countries: LocationCountry[] }>(res);
    return data.countries || [];
  },

  async createCountry(payload: {
    name: string;
    code: string;
    is_active?: boolean;
  }): Promise<LocationCountry> {
    const res = await secureFetch('/api/admin/locations/countries', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonResponse<{ country: LocationCountry }>(res);
    notifyLocationsUpdated();
    return data.country;
  },

  async updateCountry(
    id: string,
    payload: { name?: string; code?: string; is_active?: boolean }
  ): Promise<LocationCountry> {
    const res = await secureFetch(`/api/admin/locations/countries/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonResponse<{ country: LocationCountry }>(res);
    notifyLocationsUpdated();
    return data.country;
  },

  async toggleCountryStatus(id: string, is_active: boolean): Promise<LocationCountry> {
    const res = await secureFetch(`/api/admin/locations/countries/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active }),
    });
    const data = await parseJsonResponse<{ country: LocationCountry }>(res);
    notifyLocationsUpdated();
    return data.country;
  },

  async deleteCountry(id: string): Promise<void> {
    const res = await secureFetch(`/api/admin/locations/countries/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    await parseJsonResponse(res);
    notifyLocationsUpdated();
  },

  async getDistricts(countryId?: string): Promise<LocationDistrict[]> {
    const q = countryId ? `?country_id=${encodeURIComponent(countryId)}` : '';
    const res = await secureFetch(`/api/admin/locations/districts${q}`);
    const data = await parseJsonResponse<{ districts: LocationDistrict[] }>(res);
    return data.districts || [];
  },

  async createDistrict(payload: {
    country_id: string;
    name: string;
    bn_name?: string;
    division?: string;
    is_inside_dhaka?: boolean;
    is_active?: boolean;
  }): Promise<LocationDistrict> {
    const res = await secureFetch('/api/admin/locations/districts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonResponse<{ district: LocationDistrict }>(res);
    notifyLocationsUpdated();
    return data.district;
  },

  async updateDistrict(
    id: string,
    payload: {
      country_id?: string;
      name?: string;
      bn_name?: string;
      division?: string;
      is_inside_dhaka?: boolean;
      is_active?: boolean;
    }
  ): Promise<LocationDistrict> {
    const res = await secureFetch(`/api/admin/locations/districts/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonResponse<{ district: LocationDistrict }>(res);
    notifyLocationsUpdated();
    return data.district;
  },

  async toggleDistrictStatus(id: string, is_active: boolean): Promise<LocationDistrict> {
    const res = await secureFetch(`/api/admin/locations/districts/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active }),
    });
    const data = await parseJsonResponse<{ district: LocationDistrict }>(res);
    notifyLocationsUpdated();
    return data.district;
  },

  async deleteDistrict(id: string): Promise<void> {
    const res = await secureFetch(`/api/admin/locations/districts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    await parseJsonResponse(res);
    notifyLocationsUpdated();
  },

  async getThanas(districtId?: string, countryId?: string): Promise<LocationThana[]> {
    const params = new URLSearchParams();
    if (districtId) params.set('district_id', districtId);
    if (countryId) params.set('country_id', countryId);
    const q = params.toString() ? `?${params.toString()}` : '';
    const res = await secureFetch(`/api/admin/locations/thanas${q}`);
    const data = await parseJsonResponse<{ thanas: LocationThana[] }>(res);
    return data.thanas || [];
  },

  async createThana(payload: {
    district_id: string;
    name: string;
    is_active?: boolean;
  }): Promise<LocationThana> {
    const res = await secureFetch('/api/admin/locations/thanas', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonResponse<{ thana: LocationThana }>(res);
    notifyLocationsUpdated();
    return data.thana;
  },

  async updateThana(
    id: string,
    payload: { district_id?: string; name?: string; is_active?: boolean }
  ): Promise<LocationThana> {
    const res = await secureFetch(`/api/admin/locations/thanas/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    const data = await parseJsonResponse<{ thana: LocationThana }>(res);
    notifyLocationsUpdated();
    return data.thana;
  },

  async toggleThanaStatus(id: string, is_active: boolean): Promise<LocationThana> {
    const res = await secureFetch(`/api/admin/locations/thanas/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active }),
    });
    const data = await parseJsonResponse<{ thana: LocationThana }>(res);
    notifyLocationsUpdated();
    return data.thana;
  },

  async deleteThana(id: string): Promise<void> {
    const res = await secureFetch(`/api/admin/locations/thanas/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    await parseJsonResponse(res);
    notifyLocationsUpdated();
  },

  async getDisplaySettings(): Promise<LocationDisplaySettingRow[]> {
    const res = await secureFetch('/api/admin/locations/display-settings');
    const data = await parseJsonResponse<{ settings: LocationDisplaySettingRow[] }>(res);
    return data.settings || [];
  },

  async updateDisplaySettings(
    settings: Array<{
      page_key: LocationPageKey;
      show_country: boolean;
      show_district: boolean;
      show_thana: boolean;
    }>
  ): Promise<LocationDisplaySettingRow[]> {
    const res = await secureFetch('/api/admin/locations/display-settings', {
      method: 'PUT',
      body: JSON.stringify({ settings }),
    });
    const data = await parseJsonResponse<{ settings: LocationDisplaySettingRow[] }>(res);
    notifyLocationsUpdated();
    return data.settings || [];
  },
};
