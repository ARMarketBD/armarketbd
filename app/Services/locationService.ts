import fs from 'fs';
import path from 'path';
import { PLATFORM_SETTINGS_FILE } from '../../config/paths';
import crypto from 'crypto';
import { database } from '../../database/drizzle';
import {
  INITIAL_DISTRICTS,
  DISTRICT_THANAS_MAP,
  DistrictDeliveryRate,
  DeliverySettingsConfig,
} from '../../src/services/deliverySettings';
import { SUPPLIER_LOCATIONS } from '../../src/data/locationData';
import { hasModuleActionPermission, isFullAdminSubject } from '../../src/utils/rbacCatalog';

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
  created_at: string;
  updated_at: string;
  districts_count?: number;
  active_districts_count?: number;
}

export interface LocationDistrict {
  id: string;
  country_id: string;
  country_name?: string;
  country_code?: string;
  name: string;
  bn_name: string;
  division: string;
  is_inside_dhaka: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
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
  created_at: string;
  updated_at: string;
}

export interface LocationDisplaySettingRow {
  page_key: LocationPageKey;
  label: string;
  show_country: boolean;
  show_district: boolean;
  show_thana: boolean;
  updated_at: string;
}

export interface SyncedDistrictDeliveryRate extends DistrictDeliveryRate {
  country_id: string;
  is_active: boolean;
  is_charge_configured: boolean;
  base_charge: number;
  configured_charge: number | null;
}

export class LocationValidationError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = 'LocationValidationError';
  }
}

export const LOCATION_PERMISSIONS = [
  {
    key: 'location:manage',
    label: 'Location Management (Full Access)',
    group: 'Location Management',
  },
  {
    key: 'location:countries',
    label: 'Country Management',
    group: 'Location Management',
  },
  {
    key: 'location:districts',
    label: 'District Management',
    group: 'Location Management',
  },
  {
    key: 'location:thanas',
    label: 'Thana Management',
    group: 'Location Management',
  },
  {
    key: 'location:display_settings',
    label: 'Location Display Settings',
    group: 'Location Management',
  },
] as const;

export function isSuperAdminOrGeneralActor(user: Express.Request['user'] | undefined): boolean {
  return isFullAdminSubject(user);
}

export function canSeeLocationMenu(user: Express.Request['user'] | undefined): boolean {
  if (!user || user.role !== 'admin') return false;
  if (isSuperAdminOrGeneralActor(user)) return true;
  if (hasModuleActionPermission(user, 'location-management', 'view')) return true;
  const perms = Array.isArray(user.permissions)
    ? user.permissions.map((p) => String(p).toLowerCase().trim())
    : [];
  return perms.some(
    (p) =>
      p === 'location-management' ||
      p === 'location:manage' ||
      p.startsWith('location:') ||
      p.startsWith('location-management-')
  );
}

export function canAccessLocationSection(
  user: Express.Request['user'] | undefined,
  section?: 'countries' | 'districts' | 'thanas' | 'display_settings'
): boolean {
  if (!user || user.role !== 'admin') return false;
  if (isSuperAdminOrGeneralActor(user)) return true;
  const perms = Array.isArray(user.permissions)
    ? user.permissions.map((p) => String(p).toLowerCase().trim())
    : [];
  if (
    perms.includes('location-management') ||
    perms.includes('location:manage') ||
    perms.some((p) => p.startsWith('module:location-management:'))
  ) {
    return true;
  }
  if (!section) return canSeeLocationMenu(user);
  const viewKeyMap: Record<string, string[]> = {
    countries: ['location:countries', 'location-management-countries'],
    districts: ['location:districts', 'location-management-districts'],
    thanas: ['location:thanas', 'location-management-thanas'],
    display_settings: ['location:display_settings', 'location-management-display'],
  };
  return (viewKeyMap[section] || []).some((k) => perms.includes(k));
}

export const DEFAULT_LOCATION_DISPLAY_SETTINGS: Array<{
  page_key: LocationPageKey;
  label: string;
  show_country: boolean;
  show_district: boolean;
  show_thana: boolean;
}> = [
  { page_key: 'shop', label: 'Shop Page', show_country: true, show_district: true, show_thana: false },
  { page_key: 'retail', label: 'Retail Page', show_country: true, show_district: true, show_thana: false },
  { page_key: 'wholesale', label: 'Wholesale Page', show_country: true, show_district: true, show_thana: false },
  { page_key: 'import', label: 'Import Page', show_country: true, show_district: true, show_thana: false },
  { page_key: 'sellers', label: 'Sellers Directory', show_country: true, show_district: true, show_thana: false },
  { page_key: 'checkout', label: 'Checkout Page', show_country: false, show_district: true, show_thana: true },
  {
    page_key: 'importer_form',
    label: 'Importer Product Add Form',
    show_country: true,
    show_district: false,
    show_thana: false,
  },
];

const EXTRA_IMPORT_COUNTRIES: Array<{
  id: string;
  name: string;
  code: string;
  cities: string[];
}> = [
  { id: 'th', name: 'Thailand', code: 'TH', cities: ['Bangkok', 'Chiang Mai', 'Phuket', 'Chonburi'] },
  { id: 'vn', name: 'Vietnam', code: 'VN', cities: ['Ho Chi Minh City', 'Hanoi', 'Da Nang', 'Hai Phong'] },
  { id: 'tr', name: 'Turkey', code: 'TR', cities: ['Istanbul', 'Ankara', 'Izmir', 'Bursa'] },
  { id: 'ae', name: 'UAE', code: 'AE', cities: ['Dubai', 'Abu Dhabi', 'Sharjah'] },
  { id: 'my', name: 'Malaysia', code: 'MY', cities: ['Kuala Lumpur', 'Penang', 'Johor Bahru'] },
  { id: 'pk', name: 'Pakistan', code: 'PK', cities: ['Karachi', 'Lahore', 'Sialkot', 'Faisalabad'] },
  { id: 'id', name: 'Indonesia', code: 'ID', cities: ['Jakarta', 'Surabaya', 'Bandung'] },
  { id: 'sg', name: 'Singapore', code: 'SG', cities: ['Singapore'] },
  { id: 'tw', name: 'Taiwan', code: 'TW', cities: ['Taipei', 'Taichung', 'Kaohsiung'] },
];

function slugifyKey(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function getSettingsFilePath(): string {
  return PLATFORM_SETTINGS_FILE;
}

function readPlatformSettingsRaw(): any {
  const settingsFile = getSettingsFilePath();
  try {
    if (fs.existsSync(settingsFile)) {
      const raw = fs.readFileSync(settingsFile, 'utf-8');
      return JSON.parse(raw);
    }
  } catch (err) {
    console.warn('Could not parse platform_settings.json:', err);
  }
  return {};
}

function writePlatformSettingsRaw(nextSettings: any): void {
  const settingsFile = getSettingsFilePath();
  const dir = path.dirname(settingsFile);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(settingsFile, JSON.stringify(nextSettings, null, 2), 'utf-8');
}

let seededOnce = false;

export async function ensureLocationsSeeded(): Promise<void> {
  if (seededOnce) {
    // Still verify row counts quickly in case tests truncated tables
    const countRow = await database.prepare('SELECT COUNT(*) AS cnt FROM countries').get() as { cnt?: number } | undefined;
    if (Number(countRow?.cnt || 0) > 0) return;
  }

  const countryCountRow = await database.prepare('SELECT COUNT(*) AS cnt FROM countries').get() as
    | { cnt?: number }
    | undefined;
  const displayCountRow = await database.prepare('SELECT COUNT(*) AS cnt FROM location_display_settings').get() as
    | { cnt?: number }
    | undefined;

  const nowIso = new Date().toISOString();

  if (Number(countryCountRow?.cnt || 0) === 0) {
    await database.transaction(async () => {
      const insertCountry = database.prepare(
        `INSERT OR IGNORE INTO countries (id, name, code, is_active, created_at, updated_at)
         VALUES (?, ?, ?, 1, ?, ?)`
      );
      const insertDistrict = database.prepare(
        `INSERT OR IGNORE INTO districts (id, country_id, name, bn_name, division, is_inside_dhaka, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
      );
      const insertThana = database.prepare(
        `INSERT OR IGNORE INTO thanas (id, district_id, name, is_active, created_at, updated_at)
         VALUES (?, ?, ?, 1, ?, ?)`
      );

      // 1. Seed Bangladesh first (preserving exact 64 district IDs & Thanas)
      await insertCountry.run('bd', 'Bangladesh', 'BD', nowIso, nowIso);

      for (const dist of INITIAL_DISTRICTS) {
        await insertDistrict.run(
          dist.id,
          'bd',
          dist.name,
          dist.bn_name || '',
          dist.division || 'Bangladesh',
          dist.is_inside_dhaka ? 1 : 0,
          nowIso,
          nowIso
        );

        const thanas = DISTRICT_THANAS_MAP[dist.id] || [];
        for (const thanaName of thanas) {
          const tId = `thana_${dist.id}_${slugifyKey(thanaName)}`;
          await insertThana.run(tId, dist.id, thanaName, nowIso, nowIso);
        }
      }

      // 2. Seed major international countries & districts/cities
      for (const loc of SUPPLIER_LOCATIONS) {
        if (loc.code.toUpperCase() === 'BD') continue;
        const cId = loc.code.toLowerCase();
        await insertCountry.run(cId, loc.country, loc.code.toUpperCase(), nowIso, nowIso);
        for (const city of loc.cities) {
          const dId = `dist_${cId}_${slugifyKey(city)}`;
          await insertDistrict.run(dId, cId, city, '', loc.country, 0, nowIso, nowIso);
        }
      }

      for (const extra of EXTRA_IMPORT_COUNTRIES) {
        await insertCountry.run(extra.id, extra.name, extra.code.toUpperCase(), nowIso, nowIso);
        for (const city of extra.cities) {
          const dId = `dist_${extra.id}_${slugifyKey(city)}`;
          await insertDistrict.run(dId, extra.id, city, '', extra.name, 0, nowIso, nowIso);
        }
      }
    });
  }

  if (Number(displayCountRow?.cnt || 0) < DEFAULT_LOCATION_DISPLAY_SETTINGS.length) {
    const insertDisplay = database.prepare(
      `INSERT OR IGNORE INTO location_display_settings (page_key, label, show_country, show_district, show_thana, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    for (const row of DEFAULT_LOCATION_DISPLAY_SETTINGS) {
      await insertDisplay.run(
        row.page_key,
        row.label,
        row.show_country ? 1 : 0,
        row.show_district ? 1 : 0,
        row.show_thana ? 1 : 0,
        nowIso
      );
    }
  }

  // Ensure legacy Bengali bn_name entries stored in existing SQLite DBs are cleared
  try {
    const dirtyRows = await database
      .prepare(`SELECT id, bn_name FROM districts WHERE bn_name IS NOT NULL AND bn_name != ''`)
      .all() as Array<{ id: string; bn_name: string }>;
    const clearStmt = database.prepare(`UPDATE districts SET bn_name = '' WHERE id = ?`);
    for (const r of dirtyRows) {
      if (/[\u0980-\u09FF]/.test(String(r.bn_name || ''))) {
        await clearStmt.run(r.id);
      }
    }
  } catch {
    // Non-fatal cleanup
  }

  seededOnce = true;
}

function getSavedDeliveryStateMap(): {
  globalExtraPerKg: number;
  ratesById: Map<string, { base_charge: number | null; is_charge_configured: boolean }>;
  updatedAt: string;
} {
  const parsed = readPlatformSettingsRaw();
  const ds = parsed?.deliverySettings;
  const ratesById = new Map<string, { base_charge: number | null; is_charge_configured: boolean }>();

  if (ds && Array.isArray(ds.district_base_rates)) {
    for (const item of ds.district_base_rates) {
      if (!item || !item.id) continue;
      const key = String(item.id).trim().toLowerCase();
      const explicitlyUnconfigured = item.is_charge_configured === false || item.base_charge === null;
      const numericCharge = Number(item.base_charge);
      if (explicitlyUnconfigured) {
        ratesById.set(key, { base_charge: null, is_charge_configured: false });
      } else if (Number.isFinite(numericCharge) && numericCharge >= 0) {
        ratesById.set(key, { base_charge: Math.round(numericCharge * 100) / 100, is_charge_configured: true });
      }
    }
  }

  return {
    globalExtraPerKg: Number.isFinite(Number(ds?.global_extra_per_kg)) ? Number(ds.global_extra_per_kg) : 30,
    ratesById,
    updatedAt: typeof ds?.updated_at === 'string' ? ds.updated_at : new Date().toISOString(),
  };
}

function mapCountryRow(row: any): LocationCountry {
  return {
    id: String(row.id),
    name: String(row.name),
    code: String(row.code),
    is_active: Boolean(row.is_active),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    ...(row.districts_count !== undefined ? { districts_count: Number(row.districts_count || 0) } : {}),
    ...(row.active_districts_count !== undefined
      ? { active_districts_count: Number(row.active_districts_count || 0) }
      : {}),
  };
}

function mapDistrictRow(row: any): LocationDistrict {
  return {
    id: String(row.id),
    country_id: String(row.country_id),
    ...(row.country_name !== undefined ? { country_name: String(row.country_name) } : {}),
    ...(row.country_code !== undefined ? { country_code: String(row.country_code) } : {}),
    name: String(row.name),
    bn_name: row.bn_name ? String(row.bn_name).replace(/[\u0980-\u09FF]+/g, '').trim() : '',
    division: row.division ? String(row.division) : '',
    is_inside_dhaka: Boolean(row.is_inside_dhaka),
    is_active: Boolean(row.is_active),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    ...(row.thanas_count !== undefined ? { thanas_count: Number(row.thanas_count || 0) } : {}),
    ...(row.active_thanas_count !== undefined
      ? { active_thanas_count: Number(row.active_thanas_count || 0) }
      : {}),
  };
}

function mapThanaRow(row: any): LocationThana {
  return {
    id: String(row.id),
    district_id: String(row.district_id),
    ...(row.district_name !== undefined ? { district_name: String(row.district_name) } : {}),
    ...(row.country_id !== undefined ? { country_id: String(row.country_id) } : {}),
    ...(row.country_name !== undefined ? { country_name: String(row.country_name) } : {}),
    name: String(row.name),
    is_active: Boolean(row.is_active),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function safeJsonArray(raw: unknown): any[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const locationService = {
  // =========================================================================
  // COUNTRY CRUD
  // =========================================================================
  async listCountriesAdmin(): Promise<LocationCountry[]> {
    await ensureLocationsSeeded();
    const rows = await database
      .prepare(
        `SELECT c.*,
                COUNT(d.id) AS districts_count,
                SUM(CASE WHEN d.is_active = 1 THEN 1 ELSE 0 END) AS active_districts_count
         FROM countries c
         LEFT JOIN districts d ON d.country_id = c.id
         GROUP BY c.id
         ORDER BY CASE WHEN LOWER(c.code) = 'bd' THEN 0 ELSE 1 END, c.name ASC`
      )
      .all();
    return rows.map(mapCountryRow);
  },

  async createCountry(input: { name: string; code: string; is_active?: boolean }): Promise<LocationCountry> {
    return database.transaction(async () => {
      await ensureLocationsSeeded();
      const name = String(input.name || '').trim();
      const code = String(input.code || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');

      if (name.length < 2 || name.length > 80) {
        throw new LocationValidationError(400, 'Country name must be between 2 and 80 characters.');
      }
      if (code.length < 2 || code.length > 5) {
        throw new LocationValidationError(400, 'Country ISO code must be 2 to 5 alphanumeric characters (e.g. BD, CN, US).');
      }

      const dupName = await database
        .prepare('SELECT id FROM countries WHERE LOWER(name) = LOWER(?)')
        .get(name);
      if (dupName) {
        throw new LocationValidationError(409, `Country "${name}" already exists.`);
      }

      const dupCode = await database
        .prepare('SELECT id FROM countries WHERE UPPER(code) = UPPER(?)')
        .get(code);
      if (dupCode) {
        throw new LocationValidationError(409, `Country code "${code}" is already assigned to another country.`);
      }

      const baseId = code.toLowerCase();
      const existingId = await database.prepare('SELECT id FROM countries WHERE id = ?').get(baseId);
      const id = existingId ? `ctry_${baseId}_${crypto.randomBytes(3).toString('hex')}` : baseId;
      const nowIso = new Date().toISOString();
      const isActive = input.is_active === false ? 0 : 1;

      await database
        .prepare(
          `INSERT INTO countries (id, name, code, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(id, name, code, isActive, nowIso, nowIso);

      const created = await database
        .prepare('SELECT *, 0 AS districts_count, 0 AS active_districts_count FROM countries WHERE id = ?')
        .get(id);
      return mapCountryRow(created);
    });
  },

  async updateCountry(
    id: string,
    input: { name?: string; code?: string; is_active?: boolean }
  ): Promise<LocationCountry> {
    return database.transaction(async () => {
      await ensureLocationsSeeded();
      const existing = await database.prepare('SELECT * FROM countries WHERE id = ?').get(id) as any;
      if (!existing) {
        throw new LocationValidationError(404, 'Country not found.');
      }

      const nextName =
        input.name !== undefined ? String(input.name || '').trim() : String(existing.name);
      const nextCode =
        input.code !== undefined
          ? String(input.code || '')
              .trim()
              .toUpperCase()
              .replace(/[^A-Z0-9]/g, '')
          : String(existing.code);
      const nextActive =
        input.is_active !== undefined ? (input.is_active ? 1 : 0) : Number(existing.is_active);

      if (nextName.length < 2 || nextName.length > 80) {
        throw new LocationValidationError(400, 'Country name must be between 2 and 80 characters.');
      }
      if (nextCode.length < 2 || nextCode.length > 5) {
        throw new LocationValidationError(400, 'Country ISO code must be 2 to 5 alphanumeric characters.');
      }
      if (existing.id === 'bd' && nextCode !== 'BD') {
        throw new LocationValidationError(
          400,
          'Primary Bangladesh country ISO code (BD) cannot be changed because delivery settings depend on it.'
        );
      }

      const dupName = await database
        .prepare('SELECT id FROM countries WHERE LOWER(name) = LOWER(?) AND id != ?')
        .get(nextName, id);
      if (dupName) {
        throw new LocationValidationError(409, `Another country named "${nextName}" already exists.`);
      }

      const dupCode = await database
        .prepare('SELECT id FROM countries WHERE UPPER(code) = UPPER(?) AND id != ?')
        .get(nextCode, id);
      if (dupCode) {
        throw new LocationValidationError(409, `Country code "${nextCode}" is already used by another country.`);
      }

      const nowIso = new Date().toISOString();
      await database
        .prepare(
          `UPDATE countries SET name = ?, code = ?, is_active = ?, updated_at = ? WHERE id = ?`
        )
        .run(nextName, nextCode, nextActive, nowIso, id);

      const updated = await database
        .prepare(
          `SELECT c.*,
                COUNT(d.id) AS districts_count,
                SUM(CASE WHEN d.is_active = 1 THEN 1 ELSE 0 END) AS active_districts_count
         FROM countries c
         LEFT JOIN districts d ON d.country_id = c.id
         WHERE c.id = ?
         GROUP BY c.id`
        )
        .get(id);
      return mapCountryRow(updated);
    });
  },

  async deleteCountry(id: string): Promise<{ deletedId: string; name: string }> {
    return database.transaction(async () => {
      await ensureLocationsSeeded();
      const existing = await database.prepare('SELECT * FROM countries WHERE id = ?').get(id) as any;
      if (!existing) {
        throw new LocationValidationError(404, 'Country not found.');
      }

      if (existing.id === 'bd' || String(existing.code).toUpperCase() === 'BD') {
        throw new LocationValidationError(
          409,
          'Bangladesh cannot be deleted because checkout and district delivery charges depend on it. Toggle Inactive instead if needed.'
        );
      }

      const districtCount = await database
        .prepare('SELECT COUNT(*) AS cnt FROM districts WHERE country_id = ?')
        .get(id) as { cnt?: number } | undefined;
      if (Number(districtCount?.cnt || 0) > 0) {
        throw new LocationValidationError(
          409,
          `Cannot delete "${existing.name}" because ${districtCount?.cnt} district(s) belong to it. Remove/deactivate districts or mark the country Inactive.`
        );
      }

      const countryNameLower = String(existing.name).trim().toLowerCase();
      const countryCodeLower = String(existing.code).trim().toLowerCase();

      const productRef = await database
        .prepare(
          `SELECT COUNT(*) AS cnt FROM products
         WHERE LOWER(COALESCE(origin_country, '')) IN (?, ?)
            OR LOWER(COALESCE(country_source, '')) IN (?, ?)`
        )
        .get(countryNameLower, countryCodeLower, countryNameLower, countryCodeLower) as
        | { cnt?: number }
        | undefined;
      if (Number(productRef?.cnt || 0) > 0) {
        throw new LocationValidationError(
          409,
          `Cannot delete "${existing.name}" because it is referenced by ${productRef?.cnt} product(s). Set it to Inactive instead.`
        );
      }

      const orderRows = await database.prepare('SELECT items FROM orders').all() as Array<{ items?: string }>;
      for (const o of orderRows) {
        const items = safeJsonArray(o.items);
        if (
          items.some((it) => {
            const oc = String(it?.origin_country || it?.originCountry || '').trim().toLowerCase();
            return oc === countryNameLower || oc === countryCodeLower;
          })
        ) {
          throw new LocationValidationError(
            409,
            `Cannot delete "${existing.name}" because existing order records reference it. Set it to Inactive instead.`
          );
        }
      }

      const userRows = await database.prepare('SELECT address, addresses FROM users').all() as Array<{
        address?: string;
        addresses?: string;
      }>;
      for (const u of userRows) {
        if (u.address && String(u.address).toLowerCase().includes(countryNameLower)) {
          throw new LocationValidationError(
            409,
            `Cannot delete "${existing.name}" because user/seller address records reference it. Set it to Inactive instead.`
          );
        }
        const addrs = safeJsonArray(u.addresses);
        if (
          addrs.some(
            (a) => String(a?.country || '').trim().toLowerCase() === countryNameLower
          )
        ) {
          throw new LocationValidationError(
            409,
            `Cannot delete "${existing.name}" because saved customer addresses reference it. Set it to Inactive instead.`
          );
        }
      }

      await database.prepare('DELETE FROM countries WHERE id = ?').run(id);
      return { deletedId: id, name: existing.name };
    });
  },

  // =========================================================================
  // DISTRICT CRUD
  // =========================================================================
  async listDistrictsAdmin(countryId?: string): Promise<LocationDistrict[]> {
    await ensureLocationsSeeded();
    const filterSql = countryId ? 'WHERE d.country_id = ?' : '';
    const params = countryId ? [countryId] : [];
    const rows = await database
      .prepare(
        `SELECT d.*, c.name AS country_name, c.code AS country_code,
                COUNT(t.id) AS thanas_count,
                SUM(CASE WHEN t.is_active = 1 THEN 1 ELSE 0 END) AS active_thanas_count
         FROM districts d
         JOIN countries c ON c.id = d.country_id
         LEFT JOIN thanas t ON t.district_id = d.id
         ${filterSql}
         GROUP BY d.id, c.name, c.code
         ORDER BY CASE WHEN d.country_id = 'bd' THEN 0 ELSE 1 END, d.name ASC`
      )
      .all(...params);

    const savedState = getSavedDeliveryStateMap();
    const initialSet = new Map(INITIAL_DISTRICTS.map((item) => [item.id.toLowerCase(), item]));

    return rows.map((row: any) => {
      const mapped = mapDistrictRow(row);
      if (mapped.country_id === 'bd' || mapped.country_code?.toUpperCase() === 'BD') {
        const saved = savedState.ratesById.get(mapped.id.toLowerCase());
        const initDef = initialSet.get(mapped.id.toLowerCase());
        if (saved) {
          mapped.base_charge = saved.base_charge;
          mapped.is_charge_configured = saved.is_charge_configured;
        } else if (initDef) {
          mapped.base_charge = initDef.base_charge;
          mapped.is_charge_configured = true;
        } else {
          mapped.base_charge = null;
          mapped.is_charge_configured = false;
        }
      }
      return mapped;
    });
  },

  async createDistrict(input: {
    country_id: string;
    name: string;
    bn_name?: string;
    division?: string;
    is_inside_dhaka?: boolean;
    is_active?: boolean;
  }): Promise<LocationDistrict> {
    return database.transaction(async () => {
      await ensureLocationsSeeded();
      const countryId = String(input.country_id || '').trim();
      const name = String(input.name || '').trim();
      const bnName = String(input.bn_name || '').trim();
      const division = String(input.division || '').trim();
      const isInsideDhaka = input.is_inside_dhaka ? 1 : 0;
      const isActive = input.is_active === false ? 0 : 1;

      if (!countryId) {
        throw new LocationValidationError(400, 'Please select a Country first.');
      }
      const country = await database.prepare('SELECT * FROM countries WHERE id = ?').get(countryId) as any;
      if (!country) {
        throw new LocationValidationError(404, 'Selected Country does not exist.');
      }
      if (name.length < 2 || name.length > 80) {
        throw new LocationValidationError(400, 'District name must be between 2 and 80 characters.');
      }

      const dup = await database
        .prepare('SELECT id FROM districts WHERE country_id = ? AND LOWER(name) = LOWER(?)')
        .get(countryId, name);
      if (dup) {
        throw new LocationValidationError(
          409,
          `District "${name}" already exists under ${country.name}. Duplicate district names within the same country are not allowed.`
        );
      }

      const baseSlug = slugifyKey(name) || crypto.randomBytes(4).toString('hex');
      const candidateId =
        countryId === 'bd' ? baseSlug : `dist_${countryId}_${baseSlug}`;
      const clash = await database.prepare('SELECT id FROM districts WHERE id = ?').get(candidateId);
      const id = clash ? `${candidateId}_${crypto.randomBytes(3).toString('hex')}` : candidateId;
      const nowIso = new Date().toISOString();

      await database
        .prepare(
          `INSERT INTO districts (id, country_id, name, bn_name, division, is_inside_dhaka, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          countryId,
          name,
          bnName,
          division || (countryId === 'bd' ? 'Dhaka' : country.name),
          isInsideDhaka,
          isActive,
          nowIso,
          nowIso
        );

      // If this is a new Bangladesh district, explicitly record unconfigured charge state in platform_settings if deliverySettings already exists
      if (countryId === 'bd') {
        const settings = readPlatformSettingsRaw();
        if (settings?.deliverySettings && Array.isArray(settings.deliverySettings.district_base_rates)) {
          const existsInRates = settings.deliverySettings.district_base_rates.some(
            (r: any) => String(r?.id || '').toLowerCase() === id.toLowerCase()
          );
          if (!existsInRates) {
            settings.deliverySettings.district_base_rates.push({
              id,
              name,
              bn_name: bnName,
              division: division || 'Bangladesh',
              base_charge: null,
              is_inside_dhaka: Boolean(isInsideDhaka),
              is_charge_configured: false,
            });
            settings.deliverySettings.updated_at = nowIso;
            writePlatformSettingsRaw(settings);
          }
        }
      }

      const created = (await this.listDistrictsAdmin(countryId)).find((d) => d.id === id);
      if (!created) {
        throw new LocationValidationError(500, 'District created but could not be reloaded.');
      }
      return created;
    });
  },

  async updateDistrict(
    id: string,
    input: {
      country_id?: string;
      name?: string;
      bn_name?: string;
      division?: string;
      is_inside_dhaka?: boolean;
      is_active?: boolean;
    }
  ): Promise<LocationDistrict> {
    return database.transaction(async () => {
      await ensureLocationsSeeded();
      const existing = await database.prepare('SELECT * FROM districts WHERE id = ?').get(id) as any;
      if (!existing) {
        throw new LocationValidationError(404, 'District not found.');
      }

      const nextCountryId =
        input.country_id !== undefined ? String(input.country_id).trim() : String(existing.country_id);
      const country = await database.prepare('SELECT * FROM countries WHERE id = ?').get(nextCountryId) as any;
      if (!country) {
        throw new LocationValidationError(404, 'Target Country not found.');
      }

      const nextName = input.name !== undefined ? String(input.name || '').trim() : String(existing.name);
      const nextBnName =
        input.bn_name !== undefined ? String(input.bn_name || '').trim() : String(existing.bn_name || '');
      const nextDivision =
        input.division !== undefined ? String(input.division || '').trim() : String(existing.division || '');
      const nextInsideDhaka =
        input.is_inside_dhaka !== undefined
          ? input.is_inside_dhaka
            ? 1
            : 0
          : Number(existing.is_inside_dhaka || 0);
      const nextActive =
        input.is_active !== undefined ? (input.is_active ? 1 : 0) : Number(existing.is_active);

      if (nextName.length < 2 || nextName.length > 80) {
        throw new LocationValidationError(400, 'District name must be between 2 and 80 characters.');
      }

      const dup = await database
        .prepare('SELECT id FROM districts WHERE country_id = ? AND LOWER(name) = LOWER(?) AND id != ?')
        .get(nextCountryId, nextName, id);
      if (dup) {
        throw new LocationValidationError(
          409,
          `District "${nextName}" already exists under ${country.name}.`
        );
      }

      const nowIso = new Date().toISOString();
      await database
        .prepare(
          `UPDATE districts
         SET country_id = ?, name = ?, bn_name = ?, division = ?, is_inside_dhaka = ?, is_active = ?, updated_at = ?
         WHERE id = ?`
        )
        .run(nextCountryId, nextName, nextBnName, nextDivision, nextInsideDhaka, nextActive, nowIso, id);

      // Keep Delivery Settings rate metadata synced if renamed or moved
      if (nextCountryId === 'bd') {
        const settings = readPlatformSettingsRaw();
        if (settings?.deliverySettings && Array.isArray(settings.deliverySettings.district_base_rates)) {
          const idx = settings.deliverySettings.district_base_rates.findIndex(
            (r: any) => String(r?.id || '').toLowerCase() === id.toLowerCase()
          );
          if (idx >= 0) {
            settings.deliverySettings.district_base_rates[idx] = {
              ...settings.deliverySettings.district_base_rates[idx],
              name: nextName,
              bn_name: nextBnName,
              division: nextDivision,
              is_inside_dhaka: Boolean(nextInsideDhaka),
            };
            settings.deliverySettings.updated_at = nowIso;
            writePlatformSettingsRaw(settings);
          }
        }
      }

      const updated = (await this.listDistrictsAdmin(nextCountryId)).find((d) => d.id === id);
      if (!updated) {
        throw new LocationValidationError(500, 'District updated but could not be reloaded.');
      }
      return updated;
    });
  },

  async deleteDistrict(id: string): Promise<{ deletedId: string; name: string }> {
    return database.transaction(async () => {
      await ensureLocationsSeeded();
      const existing = await database.prepare('SELECT * FROM districts WHERE id = ?').get(id) as any;
      if (!existing) {
        throw new LocationValidationError(404, 'District not found.');
      }

      const thanaCount = await database
        .prepare('SELECT COUNT(*) AS cnt FROM thanas WHERE district_id = ?')
        .get(id) as { cnt?: number } | undefined;
      if (Number(thanaCount?.cnt || 0) > 0) {
        throw new LocationValidationError(
          409,
          `Cannot delete district "${existing.name}" because ${thanaCount?.cnt} thana(s) exist under it. Set it to Inactive instead.`
        );
      }

      const nameLower = String(existing.name).trim().toLowerCase();
      const idLower = String(existing.id).trim().toLowerCase();

      const orderCount = await database
        .prepare(
          `SELECT COUNT(*) AS cnt FROM orders
         WHERE LOWER(COALESCE(buyer_district, '')) IN (?, ?)`
        )
        .get(nameLower, idLower) as { cnt?: number } | undefined;
      if (Number(orderCount?.cnt || 0) > 0) {
        throw new LocationValidationError(
          409,
          `Cannot delete district "${existing.name}" because it has ${orderCount?.cnt} order record(s). Set it to Inactive instead.`
        );
      }

      const userRows = await database.prepare('SELECT addresses FROM users').all() as Array<{ addresses?: string }>;
      for (const u of userRows) {
        const addrs = safeJsonArray(u.addresses);
        if (
          addrs.some((a) => {
            const dVal = String(a?.district || '').trim().toLowerCase();
            return dVal === nameLower || dVal === idLower;
          })
        ) {
          throw new LocationValidationError(
            409,
            `Cannot delete district "${existing.name}" because it is referenced in customer saved addresses. Set it to Inactive instead.`
          );
        }
      }

      if (existing.country_id === 'bd') {
        const savedState = getSavedDeliveryStateMap();
        const savedRate = savedState.ratesById.get(idLower);
        const isInitial = INITIAL_DISTRICTS.some((d) => d.id.toLowerCase() === idLower);
        if (isInitial || (savedRate && savedRate.is_charge_configured)) {
          throw new LocationValidationError(
            409,
            `Cannot delete district "${existing.name}" because it has an active Delivery Rate configured. Set it to Inactive instead.`
          );
        }

        // Clean up any unconfigured placeholder entry in platform_settings.json
        const settings = readPlatformSettingsRaw();
        if (settings?.deliverySettings && Array.isArray(settings.deliverySettings.district_base_rates)) {
          settings.deliverySettings.district_base_rates = settings.deliverySettings.district_base_rates.filter(
            (r: any) => String(r?.id || '').toLowerCase() !== idLower
          );
          writePlatformSettingsRaw(settings);
        }
      }

      await database.prepare('DELETE FROM districts WHERE id = ?').run(id);
      return { deletedId: id, name: existing.name };
    });
  },

  // =========================================================================
  // THANA CRUD
  // =========================================================================
  async listThanasAdmin(districtId?: string, countryId?: string): Promise<LocationThana[]> {
    await ensureLocationsSeeded();
    const clauses: string[] = [];
    const params: any[] = [];
    if (districtId) {
      clauses.push('t.district_id = ?');
      params.push(districtId);
    }
    if (countryId) {
      clauses.push('d.country_id = ?');
      params.push(countryId);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = await database
      .prepare(
        `SELECT t.*, d.name AS district_name, d.country_id AS country_id, c.name AS country_name
         FROM thanas t
         JOIN districts d ON d.id = t.district_id
         JOIN countries c ON c.id = d.country_id
         ${whereSql}
         ORDER BY d.name ASC, t.name ASC`
      )
      .all(...params);
    return rows.map(mapThanaRow);
  },

  async createThana(input: { district_id: string; name: string; is_active?: boolean }): Promise<LocationThana> {
    return database.transaction(async () => {
      await ensureLocationsSeeded();
      const districtId = String(input.district_id || '').trim();
      const name = String(input.name || '').trim();
      const isActive = input.is_active === false ? 0 : 1;

      if (!districtId) {
        throw new LocationValidationError(400, 'Please select a District first.');
      }
      const district = await database
        .prepare(
          `SELECT d.*, c.name AS country_name
         FROM districts d
         JOIN countries c ON c.id = d.country_id
         WHERE d.id = ?`
        )
        .get(districtId) as any;
      if (!district) {
        throw new LocationValidationError(404, 'Selected District does not exist.');
      }
      if (name.length < 2 || name.length > 80) {
        throw new LocationValidationError(400, 'Thana name must be between 2 and 80 characters.');
      }

      const dup = await database
        .prepare('SELECT id FROM thanas WHERE district_id = ? AND LOWER(name) = LOWER(?)')
        .get(districtId, name);
      if (dup) {
        throw new LocationValidationError(
          409,
          `Thana "${name}" already exists in ${district.name}. Duplicate thanas within the same district are not allowed.`
        );
      }

      const baseSlug = slugifyKey(name) || crypto.randomBytes(4).toString('hex');
      const candidateId = `thana_${districtId}_${baseSlug}`;
      const clash = await database.prepare('SELECT id FROM thanas WHERE id = ?').get(candidateId);
      const id = clash ? `${candidateId}_${crypto.randomBytes(3).toString('hex')}` : candidateId;
      const nowIso = new Date().toISOString();

      await database
        .prepare(
          `INSERT INTO thanas (id, district_id, name, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(id, districtId, name, isActive, nowIso, nowIso);

      const created = (await this.listThanasAdmin(districtId)).find((t) => t.id === id);
      if (!created) {
        throw new LocationValidationError(500, 'Thana created but could not be reloaded.');
      }
      return created;
    });
  },

  async updateThana(
    id: string,
    input: { district_id?: string; name?: string; is_active?: boolean }
  ): Promise<LocationThana> {
    return database.transaction(async () => {
      await ensureLocationsSeeded();
      const existing = await database.prepare('SELECT * FROM thanas WHERE id = ?').get(id) as any;
      if (!existing) {
        throw new LocationValidationError(404, 'Thana not found.');
      }

      const nextDistrictId =
        input.district_id !== undefined ? String(input.district_id).trim() : String(existing.district_id);
      const district = await database.prepare('SELECT * FROM districts WHERE id = ?').get(nextDistrictId) as any;
      if (!district) {
        throw new LocationValidationError(404, 'Target District not found.');
      }

      const nextName = input.name !== undefined ? String(input.name || '').trim() : String(existing.name);
      const nextActive =
        input.is_active !== undefined ? (input.is_active ? 1 : 0) : Number(existing.is_active);

      if (nextName.length < 2 || nextName.length > 80) {
        throw new LocationValidationError(400, 'Thana name must be between 2 and 80 characters.');
      }

      const dup = await database
        .prepare('SELECT id FROM thanas WHERE district_id = ? AND LOWER(name) = LOWER(?) AND id != ?')
        .get(nextDistrictId, nextName, id);
      if (dup) {
        throw new LocationValidationError(
          409,
          `Thana "${nextName}" already exists in ${district.name}.`
        );
      }

      const nowIso = new Date().toISOString();
      await database
        .prepare(`UPDATE thanas SET district_id = ?, name = ?, is_active = ?, updated_at = ? WHERE id = ?`)
        .run(nextDistrictId, nextName, nextActive, nowIso, id);

      const updated = (await this.listThanasAdmin(nextDistrictId)).find((t) => t.id === id);
      if (!updated) {
        throw new LocationValidationError(500, 'Thana updated but could not be reloaded.');
      }
      return updated;
    });
  },

  async deleteThana(id: string): Promise<{ deletedId: string; name: string }> {
    return database.transaction(async () => {
      await ensureLocationsSeeded();
      const existing = await database
        .prepare(
          `SELECT t.*, d.name AS district_name
         FROM thanas t
         JOIN districts d ON d.id = t.district_id
         WHERE t.id = ?`
        )
        .get(id) as any;
      if (!existing) {
        throw new LocationValidationError(404, 'Thana not found.');
      }

      const thanaLower = String(existing.name).trim().toLowerCase();
      const distLower = String(existing.district_name || '').trim().toLowerCase();

      const orderRows = await database
        .prepare('SELECT buyer_district, buyer_thana, shipping_address FROM orders')
        .all() as Array<{ buyer_district?: string; buyer_thana?: string; shipping_address?: string }>;
      for (const o of orderRows) {
        const oDist = String(o.buyer_district || '').trim().toLowerCase();
        const oThana = String(o.buyer_thana || '').trim().toLowerCase();
        if (oThana && oThana === thanaLower && (!oDist || oDist === distLower)) {
          throw new LocationValidationError(
            409,
            `Cannot delete thana "${existing.name}" because it is referenced in existing orders. Set it to Inactive instead.`
          );
        }
        if (
          oDist === distLower &&
          o.shipping_address &&
          String(o.shipping_address).toLowerCase().includes(`, ${thanaLower},`)
        ) {
          throw new LocationValidationError(
            409,
            `Cannot delete thana "${existing.name}" because it is referenced in existing order shipping addresses. Set it to Inactive instead.`
          );
        }
      }

      const userRows = await database.prepare('SELECT addresses FROM users').all() as Array<{ addresses?: string }>;
      for (const u of userRows) {
        const addrs = safeJsonArray(u.addresses);
        if (
          addrs.some(
            (a) =>
              String(a?.thana || '').trim().toLowerCase() === thanaLower &&
              (!a?.district || String(a.district).trim().toLowerCase() === distLower)
          )
        ) {
          throw new LocationValidationError(
            409,
            `Cannot delete thana "${existing.name}" because it is used in customer saved addresses. Set it to Inactive instead.`
          );
        }
      }

      await database.prepare('DELETE FROM thanas WHERE id = ?').run(id);
      return { deletedId: id, name: existing.name };
    });
  },

  // =========================================================================
  // DISPLAY SETTINGS CRUD
  // =========================================================================
  async getDisplaySettings(): Promise<LocationDisplaySettingRow[]> {
    await ensureLocationsSeeded();
    const orderKeys = DEFAULT_LOCATION_DISPLAY_SETTINGS.map((d) => d.page_key);
    const rows = await database.prepare('SELECT * FROM location_display_settings').all() as any[];
    const byKey = new Map(rows.map((r) => [String(r.page_key), r]));

    return orderKeys.map((pk) => {
      const row = byKey.get(pk);
      const def = DEFAULT_LOCATION_DISPLAY_SETTINGS.find((d) => d.page_key === pk)!;
      if (!row) {
        return {
          ...def,
          updated_at: new Date().toISOString(),
        };
      }
      return {
        page_key: pk,
        label: String(row.label || def.label),
        show_country: pk === 'checkout' ? false : Boolean(row.show_country),
        show_district: Boolean(row.show_district),
        show_thana: Boolean(row.show_thana),
        updated_at: String(row.updated_at || new Date().toISOString()),
      };
    });
  },

  async getDisplaySettingsMap(): Promise<Record<LocationPageKey, LocationDisplaySettingRow>> {
    const list = await this.getDisplaySettings();
    const map: any = {};
    for (const item of list) {
      map[item.page_key] = item;
    }
    return map;
  },

  async updateDisplaySettings(
    settingsList: Array<{
      page_key: string;
      show_country?: boolean;
      show_district?: boolean;
      show_thana?: boolean;
    }>
  ): Promise<LocationDisplaySettingRow[]> {
    await ensureLocationsSeeded();
    if (!Array.isArray(settingsList)) {
      throw new LocationValidationError(400, 'settings array is required.');
    }

    const nowIso = new Date().toISOString();
    const upsert = database.prepare(
      `INSERT INTO location_display_settings (page_key, label, show_country, show_district, show_thana, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(page_key) DO UPDATE SET
         show_country = excluded.show_country,
         show_district = excluded.show_district,
         show_thana = excluded.show_thana,
         updated_at = excluded.updated_at`
    );

    const validKeys = new Set(DEFAULT_LOCATION_DISPLAY_SETTINGS.map((d) => d.page_key));
    for (const item of settingsList) {
      const pk = String(item?.page_key || '').trim() as LocationPageKey;
      if (!validKeys.has(pk)) continue;
      const def = DEFAULT_LOCATION_DISPLAY_SETTINGS.find((d) => d.page_key === pk)!;
      // Checkout page is strictly Bangladesh-only (Country hidden)
      const showCountry = pk === 'checkout' ? 0 : item.show_country ? 1 : 0;
      const showDistrict = item.show_district ? 1 : 0;
      const showThana = item.show_thana ? 1 : 0;
      await upsert.run(pk, def.label, showCountry, showDistrict, showThana, nowIso);
    }

    return await this.getDisplaySettings();
  },

  // =========================================================================
  // PUBLIC STOREFRONT & FORM PAYLOAD
  // =========================================================================
  async getPublicLocationsPayload() {
    await ensureLocationsSeeded();
    const activeCountries = (await database
      .prepare(
        `SELECT * FROM countries WHERE is_active = 1
         ORDER BY CASE WHEN LOWER(code) = 'bd' THEN 0 ELSE 1 END, name ASC`
      )
      .all())
      .map(mapCountryRow);

    const activeCountryIds = new Set(activeCountries.map((c) => c.id));
    const countryById = new Map(activeCountries.map((c) => [c.id, c]));

    const activeDistrictRows = (await database
      .prepare(
        `SELECT d.*, c.name AS country_name, c.code AS country_code
         FROM districts d
         JOIN countries c ON c.id = d.country_id
         WHERE d.is_active = 1 AND c.is_active = 1
         ORDER BY CASE WHEN d.country_id = 'bd' THEN 0 ELSE 1 END, d.name ASC`
      )
      .all())
      .filter((r: any) => activeCountryIds.has(String(r.country_id)))
      .map(mapDistrictRow);

    const activeDistrictIds = new Set(activeDistrictRows.map((d) => d.id));
    const activeThanaRows = (await database
      .prepare(
        `SELECT t.*, d.name AS district_name, d.country_id AS country_id
         FROM thanas t
         JOIN districts d ON d.id = t.district_id
         JOIN countries c ON c.id = d.country_id
         WHERE t.is_active = 1 AND d.is_active = 1 AND c.is_active = 1
         ORDER BY t.name ASC`
      )
      .all())
      .filter((r: any) => activeDistrictIds.has(String(r.district_id)))
      .map(mapThanaRow);

    const districtsByCountryId: Record<string, LocationDistrict[]> = {};
    const districtsByCountryName: Record<string, LocationDistrict[]> = {};
    for (const d of activeDistrictRows) {
      if (!districtsByCountryId[d.country_id]) districtsByCountryId[d.country_id] = [];
      districtsByCountryId[d.country_id].push(d);
      const cName = countryById.get(d.country_id)?.name || d.country_name || '';
      if (cName) {
        if (!districtsByCountryName[cName]) districtsByCountryName[cName] = [];
        districtsByCountryName[cName].push(d);
      }
    }

    const thanasByDistrictId: Record<string, LocationThana[]> = {};
    const thanasByDistrictName: Record<string, string[]> = {};
    for (const t of activeThanaRows) {
      if (!thanasByDistrictId[t.district_id]) thanasByDistrictId[t.district_id] = [];
      thanasByDistrictId[t.district_id].push(t);
      const dKey = String(t.district_name || '').trim().toLowerCase();
      if (dKey) {
        if (!thanasByDistrictName[dKey]) thanasByDistrictName[dKey] = [];
        thanasByDistrictName[dKey].push(t.name);
      }
      if (!thanasByDistrictName[t.district_id]) thanasByDistrictName[t.district_id] = [];
      if (!thanasByDistrictName[t.district_id].includes(t.name)) {
        thanasByDistrictName[t.district_id].push(t.name);
      }
    }

    const displaySettingsList = await this.getDisplaySettings();
    const displaySettings = await this.getDisplaySettingsMap();

    return {
      countries: activeCountries,
      districts: activeDistrictRows,
      districtsByCountryId,
      districtsByCountryName,
      thanasByDistrictId,
      thanasByDistrictName,
      displaySettings,
      displaySettingsList,
      bdDistricts: activeDistrictRows.filter((d) => d.country_id === 'bd' || d.country_code === 'BD'),
    };
  },

  // =========================================================================
  // DELIVERY SETTINGS AUTO-SYNC (BANGLADESH DISTRICTS ONLY)
  // =========================================================================
  async getSyncedDeliverySettings(options?: {
    configuredOnly?: boolean;
    includeInactive?: boolean;
  }): Promise<DeliverySettingsConfig & {
    all_bd_districts: SyncedDistrictDeliveryRate[];
    active_thanas_by_district: Record<string, string[]>;
    bd_country_active: boolean;
  }> {
    await ensureLocationsSeeded();
    const configuredOnly = Boolean(options?.configuredOnly);
    const includeInactive = Boolean(options?.includeInactive);

    const bdCountry = await database
      .prepare("SELECT * FROM countries WHERE id = 'bd' OR UPPER(code) = 'BD' LIMIT 1")
      .get() as any;
    const bdCountryActive = bdCountry ? Boolean(bdCountry.is_active) : true;

    const bdDistricts = await database
      .prepare(
        `SELECT d.*
         FROM districts d
         JOIN countries c ON c.id = d.country_id
         WHERE c.id = 'bd' OR UPPER(c.code) = 'BD'
         ORDER BY CASE WHEN d.id = 'dhaka' THEN 0 ELSE 1 END, d.name ASC`
      )
      .all() as any[];

    const activeThanas = await database
      .prepare(
        `SELECT t.name, t.district_id, d.name AS district_name
         FROM thanas t
         JOIN districts d ON d.id = t.district_id
         JOIN countries c ON c.id = d.country_id
         WHERE (c.id = 'bd' OR UPPER(c.code) = 'BD')
           AND c.is_active = 1
           AND d.is_active = 1
           AND t.is_active = 1
         ORDER BY t.name ASC`
      )
      .all() as Array<{ name: string; district_id: string; district_name: string }>;

    const activeThanasByDistrict: Record<string, string[]> = {};
    for (const t of activeThanas) {
      const idKey = String(t.district_id).toLowerCase();
      const nameKey = String(t.district_name).trim().toLowerCase();
      if (!activeThanasByDistrict[idKey]) activeThanasByDistrict[idKey] = [];
      if (!activeThanasByDistrict[idKey].includes(t.name)) {
        activeThanasByDistrict[idKey].push(t.name);
      }
      if (!activeThanasByDistrict[nameKey]) activeThanasByDistrict[nameKey] = [];
      if (!activeThanasByDistrict[nameKey].includes(t.name)) {
        activeThanasByDistrict[nameKey].push(t.name);
      }
    }

    const savedState = getSavedDeliveryStateMap();
    const initialSet = new Map(INITIAL_DISTRICTS.map((item) => [item.id.toLowerCase(), item]));

    const allBdRates: SyncedDistrictDeliveryRate[] = bdDistricts.map((d) => {
      const idLower = String(d.id).toLowerCase();
      const saved = savedState.ratesById.get(idLower);
      const initDef = initialSet.get(idLower);

      let configuredCharge: number | null = null;
      let isConfigured = false;

      if (saved) {
        configuredCharge = saved.base_charge;
        isConfigured = saved.is_charge_configured && saved.base_charge !== null;
      } else if (initDef) {
        configuredCharge = initDef.base_charge;
        isConfigured = true;
      }

      return {
        id: String(d.id),
        country_id: String(d.country_id),
        name: String(d.name),
        bn_name: String(d.bn_name || initDef?.bn_name || '').replace(/[\u0980-\u09FF]+/g, '').trim(),
        division: String(d.division || initDef?.division || 'Dhaka'),
        is_inside_dhaka: Boolean(d.is_inside_dhaka),
        is_active: Boolean(d.is_active),
        is_charge_configured: isConfigured,
        configured_charge: configuredCharge,
        base_charge: configuredCharge !== null ? configuredCharge : 0,
      };
    });

    const filteredRates = allBdRates.filter((d) => {
      if (!includeInactive && (!bdCountryActive || !d.is_active)) return false;
      if (configuredOnly && (!d.is_charge_configured || d.configured_charge === null)) return false;
      return true;
    });

    return {
      global_extra_per_kg: savedState.globalExtraPerKg,
      district_base_rates: filteredRates,
      all_bd_districts: allBdRates,
      active_thanas_by_district: activeThanasByDistrict,
      bd_country_active: bdCountryActive,
      updated_at: savedState.updatedAt,
    };
  },

  async saveSyncedDeliverySettings(input: {
    global_extra_per_kg: number;
    district_base_rates?: Array<{
      id?: string;
      name?: string;
      base_charge?: number | null;
      is_charge_configured?: boolean;
    }>;
  }): Promise<DeliverySettingsConfig & { all_bd_districts: SyncedDistrictDeliveryRate[] }> {
    await ensureLocationsSeeded();
    const rawExtra = Number(input?.global_extra_per_kg ?? 30);
    if (!Number.isFinite(rawExtra) || rawExtra < 0) {
      throw new LocationValidationError(400, 'global_extra_per_kg must be a non-negative number.');
    }

    const currentSynced = await this.getSyncedDeliverySettings({
      configuredOnly: false,
      includeInactive: true,
    });
    const rawRates = Array.isArray(input?.district_base_rates) ? input.district_base_rates : [];

    const sanitizedRates: SyncedDistrictDeliveryRate[] = currentSynced.all_bd_districts.map((bdDist) => {
      const matched = rawRates.find(
        (r) =>
          r &&
          (String(r.id || '').trim().toLowerCase() === bdDist.id.toLowerCase() ||
            String(r.name || '').trim().toLowerCase() === bdDist.name.toLowerCase())
      );

      if (matched) {
        const explicitlyUnconfigured =
          matched.is_charge_configured === false ||
          matched.base_charge === null ||
          matched.base_charge === undefined ||
          (matched as any).base_charge === '';
        if (explicitlyUnconfigured) {
          return {
            ...bdDist,
            is_charge_configured: false,
            configured_charge: null,
            base_charge: 0,
          };
        }
        const parsedCharge = Number(matched.base_charge);
        if (Number.isFinite(parsedCharge) && parsedCharge >= 0) {
          const rounded = Math.round(parsedCharge * 100) / 100;
          return {
            ...bdDist,
            is_charge_configured: true,
            configured_charge: rounded,
            base_charge: rounded,
          };
        }
      }

      return bdDist;
    });

    const nowIso = new Date().toISOString();
    const persistedRates = sanitizedRates.map((r) => ({
      id: r.id,
      name: r.name,
      bn_name: r.bn_name,
      division: r.division,
      is_inside_dhaka: r.is_inside_dhaka,
      is_charge_configured: r.is_charge_configured,
      base_charge: r.is_charge_configured ? r.configured_charge : null,
    }));

    const deliveryConfig = {
      global_extra_per_kg: Math.round(rawExtra * 100) / 100,
      district_base_rates: persistedRates,
      updated_at: nowIso,
    };

    const platformSettings = readPlatformSettingsRaw();
    platformSettings.deliverySettings = deliveryConfig;
    writePlatformSettingsRaw(platformSettings);

    return {
      global_extra_per_kg: deliveryConfig.global_extra_per_kg,
      district_base_rates: sanitizedRates.filter((d) => d.is_active),
      all_bd_districts: sanitizedRates,
      updated_at: nowIso,
    };
  },

  async validateCheckoutLocation(input: {
    districtInput?: string;
    thanaInput?: string;
  }):
    Promise<| { valid: true; district: SyncedDistrictDeliveryRate; thanaName?: string }
    | { valid: false; error: string }> {
    await ensureLocationsSeeded();
    const districtQuery = String(input.districtInput || 'Dhaka').trim().toLowerCase();
    const synced = await this.getSyncedDeliverySettings({
      configuredOnly: false,
      includeInactive: true,
    });

    if (!synced.bd_country_active) {
      return {
        valid: false,
        error: 'Bangladesh delivery is temporarily unavailable.',
      };
    }

    const matched = synced.all_bd_districts.find(
      (d) =>
        d.id.toLowerCase() === districtQuery ||
        d.name.toLowerCase() === districtQuery ||
        (d.bn_name && d.bn_name.toLowerCase() === districtQuery)
    );

    if (!matched) {
      return {
        valid: false,
        error: `Selected delivery district "${input.districtInput}" is not a valid Bangladesh district.`,
      };
    }
    if (!matched.is_active) {
      return {
        valid: false,
        error: `Delivery to "${matched.name}" is currently inactive. Please select an active district.`,
      };
    }
    if (!matched.is_charge_configured || matched.configured_charge === null) {
      return {
        valid: false,
        error: `Delivery charge for "${matched.name}" has not been configured yet. Please select another district.`,
      };
    }

    const rawThana = String(input.thanaInput || '').trim();
    if (rawThana) {
      const dbThanaRow = await database
        .prepare(
          `SELECT id, name, is_active FROM thanas
           WHERE LOWER(district_id) = LOWER(?) AND LOWER(name) = LOWER(?)
           LIMIT 1`
        )
        .get(matched.id, rawThana) as { id: string; name: string; is_active: number } | undefined;

      if (dbThanaRow && Number(dbThanaRow.is_active) === 0) {
        return {
          valid: false,
          error: `Selected Thana "${dbThanaRow.name}" is currently inactive under ${matched.name}. Please choose another Thana.`,
        };
      }

      const activeThanas = synced.active_thanas_by_district[matched.id.toLowerCase()] || [];
      if (activeThanas.length > 0) {
        const matchedThana = activeThanas.find(
          (t) => t.toLowerCase() === rawThana.toLowerCase()
        );
        if (!matchedThana) {
          return {
            valid: false,
            error: `Selected Thana "${rawThana}" is not active under ${matched.name}. Please choose a valid Thana.`,
          };
        }
        return { valid: true, district: matched, thanaName: matchedThana };
      }
      return { valid: true, district: matched, thanaName: dbThanaRow?.name || rawThana };
    }

    return { valid: true, district: matched };
  },
};
