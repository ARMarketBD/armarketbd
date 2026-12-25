import { beforeEach, describe, expect, it } from 'vitest';
import { getTableConfig } from 'drizzle-orm/sqlite-core';
import { initializeDatabase, database } from '../../database/drizzle';
import {
  courierMerchantsTable,
  courierSettingsTable,
  courierShipmentEventsTable,
  courierShipmentsTable,
  courierThanaMapTable,
} from '../../app/Models/schema';

const TABLES = [
  courierSettingsTable,
  courierMerchantsTable,
  courierShipmentsTable,
  courierShipmentEventsTable,
  courierThanaMapTable,
];
const NOW = '2026-12-25T00:00:00.000Z';

const addShipment = async (id: string, orderId: string, sellerId: string, ref = id) =>
  await database
    .prepare(
      `INSERT INTO courier_shipments (id, order_id, seller_id, merchant_order_ref, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(id, orderId, sellerId, ref, NOW, NOW);

const addEvent = async (id: string, shipmentId: string) =>
  await database
    .prepare(
      `INSERT INTO courier_shipment_events (id, shipment_id, event_type, occurred_at, created_at)
       VALUES (?, ?, 'picked', ?, ?)`
    )
    .run(id, shipmentId, NOW, NOW);

const addMerchant = async (id: string, sellerId: string) =>
  await database
    .prepare('INSERT INTO courier_merchants (id, seller_id, created_at, updated_at) VALUES (?, ?, ?, ?)')
    .run(id, sellerId, NOW, NOW);

const addThanaMap = async (id: string, thanaId: string) =>
  await database
    .prepare(
      `INSERT INTO courier_thana_map (id, thana_id, courier_district, courier_thana, created_at, updated_at)
       VALUES (?, ?, 'Dhaka', 'Dhanmondi', ?, ?)`
    )
    .run(id, thanaId, NOW, NOW);

const count = async (table: string) => Number((await database.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as any).n);

describe('courier tables', () => {
  beforeEach(async () => {
    await initializeDatabase();
    for (const table of [...TABLES].reverse()) await database.exec(`DELETE FROM ${getTableConfig(table).name}`);
  });

  it.runIf(database.dialect === 'sqlite').each(TABLES.map((table) => [getTableConfig(table).name, table] as const))(
    'keeps the Drizzle schema and SQLite table in step for %s',
    async (name, table) => {
      const actual = (await database.prepare(`PRAGMA table_info('${name}')`).all() as any[]).map((c) => ({
        name: c.name,
        type: c.type.toLowerCase(),
        required: Boolean(c.notnull || c.pk),
        default: c.dflt_value === null ? undefined : String(c.dflt_value).replace(/'/g, ''),
      }));
      const expected = getTableConfig(table).columns.map((c) => ({
        name: c.name,
        type: c.getSQLType(),
        required: c.notNull || c.primary,
        default: c.default === undefined ? undefined : String(c.default),
      }));
      expect(actual).toEqual(expected);
    }
  );

  // Older SQLite files are upgraded in place. PostgreSQL and MySQL use database/migrations.
  it.runIf(database.dialect === 'sqlite')('adds the tables to an existing database without changing its data', async () => {
    for (const table of [...TABLES].reverse()) await database.exec(`DROP TABLE ${getTableConfig(table).name}`);
    const thanas = await count('thanas');
    await database.prepare("INSERT OR REPLACE INTO brands (id, name, slug) VALUES ('courier_keep', 'Keep', 'courier-keep')").run();

    await initializeDatabase();

    for (const table of TABLES) expect(await count(getTableConfig(table).name)).toBe(0);
    expect(await count('thanas')).toBe(thanas);
    expect(await database.prepare("SELECT name FROM brands WHERE id = 'courier_keep'").get()).toMatchObject({ name: 'Keep' });
    await database.exec("DELETE FROM brands WHERE id = 'courier_keep'");
  });

  it('keeps existing courier rows when the database is initialized again', async () => {
    await addShipment('s1', 'o1', 'seller1');
    await initializeDatabase();
    expect(await count('courier_shipments')).toBe(1);
  });

  it('allows one shipment per seller in an order', async () => {
    await addShipment('s1', 'o1', 'seller1');
    await addShipment('s2', 'o1', 'seller2');
    await expect(async () => await addShipment('s3', 'o1', 'seller1')).rejects.toThrow(/UNIQUE/);
  });

  it('allows a new shipment after the previous one is cancelled', async () => {
    await addShipment('s1', 'o1', 'seller1');
    await database.exec("UPDATE courier_shipments SET status = 'cancelled' WHERE id = 's1'");
    await addShipment('s2', 'o1', 'seller1');
    expect(await count('courier_shipments')).toBe(2);
  });

  it('rejects a reused courier order reference', async () => {
    await addShipment('s1', 'o1', 'seller1', 'REF-1');
    await expect(async () => await addShipment('s2', 'o2', 'seller1', 'REF-1')).rejects.toThrow(/UNIQUE/);
  });

  it('registers each seller once per courier', async () => {
    await addMerchant('m1', 'seller1');
    await expect(async () => await addMerchant('m2', 'seller1')).rejects.toThrow(/UNIQUE/);
  });

  it('rejects repeated tracking events and removes them with their shipment', async () => {
    await addShipment('s1', 'o1', 'seller1');
    await addEvent('e1', 's1');
    await expect(async () => await addEvent('e2', 's1')).rejects.toThrow(/UNIQUE/);
    await expect(async () => await addEvent('e3', 'missing')).rejects.toThrow(/FOREIGN KEY/);
    await database.exec("DELETE FROM courier_shipments WHERE id = 's1'");
    expect(await count('courier_shipment_events')).toBe(0);
  });

  it('maps each known thana once per courier', async () => {
    await database
      .prepare('INSERT OR IGNORE INTO countries (id, name, code, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run('courier_c', 'Courier Test', 'ZZ', NOW, NOW);
    await database
      .prepare('INSERT OR IGNORE INTO districts (id, country_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run('courier_d', 'courier_c', 'Courier District', NOW, NOW);
    await database
      .prepare('INSERT OR IGNORE INTO thanas (id, district_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run('courier_t', 'courier_d', 'Courier Thana', NOW, NOW);
    await addThanaMap('t1', 'courier_t');
    await expect(async () => await addThanaMap('t2', 'courier_t')).rejects.toThrow(/UNIQUE/);
    await expect(async () => await addThanaMap('t3', 'missing')).rejects.toThrow(/FOREIGN KEY/);
  });
});
