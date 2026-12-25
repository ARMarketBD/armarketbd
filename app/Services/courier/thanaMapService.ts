import { forEachAsync } from '../../Support/asyncCollections';
import crypto from 'crypto';
import { database } from '../../../database/drizzle';
import { ensureLocationsSeeded } from '../locationService';
import { COURIER_PROVIDER, CourierSettingsError } from './courierSettingsService';

/** Old and new official spellings of the same district. */
const DISTRICT_ALIASES: Record<string, string> = {
  chittagong: 'chattogram',
  comilla: 'cumilla',
  jessore: 'jashore',
  bogra: 'bogura',
  barisal: 'barishal',
};

const simplify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const districtKey = (name: string) => {
  const key = simplify(name).replace(/district$/, '');
  return DISTRICT_ALIASES[key] || key;
};
const thanaKey = (name: string) => simplify(name).replace(/(thana|upazila)$/, '');

export interface ThanaMatch {
  thana_id: string;
  thana: string;
  district: string;
  courier_thana: string | null;
  courier_district: string | null;
}

export async function listThanaMatches(): Promise<ThanaMatch[]> {
  await ensureLocationsSeeded();
  return await database
    .prepare(
      `SELECT t.id AS thana_id, t.name AS thana, d.name AS district, m.courier_thana, m.courier_district
       FROM thanas t
       JOIN districts d ON d.id = t.district_id
       LEFT JOIN courier_thana_map m ON m.thana_id = t.id AND m.provider = ?
       WHERE t.is_active = 1 AND d.country_id = 'bd'
       ORDER BY (m.id IS NOT NULL), d.name, t.name`
    )
    .all(COURIER_PROVIDER) as unknown as ThanaMatch[];
}

export async function listCourierAreas(): Promise<Array<{ district: string; thana: string }>> {
  return await database
    .prepare('SELECT district, thana FROM courier_areas WHERE provider = ? ORDER BY district, thana')
    .all(COURIER_PROVIDER) as any[];
}

export async function saveThanaMatch(thanaId: string, courierDistrict: string, courierThana: string): Promise<void> {
  return database.transaction(async () => {
    if (!await database.prepare('SELECT 1 FROM thanas WHERE id = ?').get(thanaId)) throw new CourierSettingsError('Unknown thana.');
    const area = await database
      .prepare('SELECT 1 FROM courier_areas WHERE provider = ? AND district = ? AND thana = ?')
      .get(COURIER_PROVIDER, courierDistrict, courierThana);
    if (!area) throw new CourierSettingsError('Choose a thana from the imported Paperfly list.');
    const now = new Date().toISOString();
    await database
      .prepare(
        `INSERT INTO courier_thana_map (id, provider, thana_id, courier_district, courier_thana, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(provider, thana_id) DO UPDATE SET
         courier_district = excluded.courier_district, courier_thana = excluded.courier_thana, updated_at = excluded.updated_at`
      )
      .run(crypto.randomUUID(), COURIER_PROVIDER, thanaId, courierDistrict, courierThana, now, now);
  });
}

/** Reads lines of "District, Thana" and matches every thana that has no match yet. */
export async function importCourierAreas(text: string): Promise<{ imported: number; matched: number; unmatched: number }> {
  const areas = String(text || '')
    .split(/\r?\n/)
    .map((line) => line.split(/[,\t]/).map((part) => part.replace(/^"|"$/g, '').trim()))
    .filter(([district, thana]) => district && thana && !(simplify(district) === 'district' && /^thana/.test(simplify(thana))))
    .map(([district, thana]) => ({ district, thana }));
  if (areas.length === 0) throw new CourierSettingsError('Add one "District, Thana" pair on each line.');
  if (areas.length > 5000) throw new CourierSettingsError('The list is too long.');

  let matched = 0;
  await database.transaction(async () => {
    await database.prepare('DELETE FROM courier_areas WHERE provider = ?').run(COURIER_PROVIDER);
    const insert = database.prepare('INSERT OR IGNORE INTO courier_areas (provider, district, thana) VALUES (?, ?, ?)');
    await forEachAsync(areas, async (area) => await insert.run(COURIER_PROVIDER, area.district, area.thana));
    // A saved match is useless once Paperfly's new list no longer has that name.
    await database
      .prepare(
        `DELETE FROM courier_thana_map WHERE provider = ? AND NOT EXISTS (
           SELECT 1 FROM courier_areas a
           WHERE a.provider = courier_thana_map.provider AND a.district = courier_thana_map.courier_district
             AND a.thana = courier_thana_map.courier_thana)`
      )
      .run(COURIER_PROVIDER);

    const byName = new Map(areas.map((area) => [`${districtKey(area.district)}|${thanaKey(area.thana)}`, area]));
    for (const row of await listThanaMatches()) {
      if (row.courier_thana) continue;
      const area = byName.get(`${districtKey(row.district)}|${thanaKey(row.thana)}`);
      if (!area) continue;
      await saveThanaMatch(row.thana_id, area.district, area.thana);
      matched += 1;
    }
  });
  return { imported: areas.length, matched, unmatched: (await listThanaMatches()).filter((row) => !row.courier_thana).length };
}

/** Paperfly's own names for a place, or null when the thana has no match. */
export async function findCourierArea(district: string, thana: string): Promise<{ district: string; thana: string } | null> {
  const match = (await listThanaMatches()).find(
    (row) => districtKey(row.district) === districtKey(district) && thanaKey(row.thana) === thanaKey(thana)
  );
  return match?.courier_thana ? { district: match.courier_district!, thana: match.courier_thana } : null;
}
