import { beforeEach, describe, expect, it } from 'vitest';
import { getTableConfig } from 'drizzle-orm/sqlite-core';
import { initializeDatabase, sqlite } from '../../database/drizzle';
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

const addShipment = (id: string, orderId: string, sellerId: string, ref = id) =>
  sqlite
    .prepare(
      `INSERT INTO courier_shipments (id, order_id, seller_id, merchant_order_ref, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(id, orderId, sellerId, ref, NOW, NOW);

const addEvent = (id: string, shipmentId: string) =>
  sqlite
    .prepare(
      `INSERT INTO courier_shipment_events (id, shipment_id, event_type, occurred_at, created_at)
       VALUES (?, ?, 'picked', ?, ?)`
    )
    .run(id, shipmentId, NOW, NOW);

const addMerchant = (id: string, sellerId: string) =>
  sqlite
    .prepare('INSERT INTO courier_merchants (id, seller_id, created_at, updated_at) VALUES (?, ?, ?, ?)')
    .run(id, sellerId, NOW, NOW);

const addThanaMap = (id: string, thanaId: string) =>
  sqlite
    .prepare(
      `INSERT INTO courier_thana_map (id, thana_id, courier_district, courier_thana, created_at, updated_at)
       VALUES (?, ?, 'Dhaka', 'Dhanmondi', ?, ?)`
    )
    .run(id, thanaId, NOW, NOW);

const count = (table: string) => Number((sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as any).n);

describe('courier tables', () => {
  beforeEach(() => {
    initializeDatabase();
    for (const table of [...TABLES].reverse()) sqlite.exec(`DELETE FROM ${getTableConfig(table).name}`);
  });

  it.each(TABLES.map((table) => [getTableConfig(table).name, table] as const))(
    'keeps the Drizzle schema and SQLite table in step for %s',
    (name, table) => {
      const actual = (sqlite.prepare(`PRAGMA table_info('${name}')`).all() as any[]).map((c) => ({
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

  it('adds the tables to an existing database without changing its data', () => {
    for (const table of [...TABLES].reverse()) sqlite.exec(`DROP TABLE ${getTableConfig(table).name}`);
    const thanas = count('thanas');
    sqlite.prepare("INSERT OR REPLACE INTO brands (id, name, slug) VALUES ('courier_keep', 'Keep', 'courier-keep')").run();

    initializeDatabase();

    for (const table of TABLES) expect(count(getTableConfig(table).name)).toBe(0);
    expect(count('thanas')).toBe(thanas);
    expect(sqlite.prepare("SELECT name FROM brands WHERE id = 'courier_keep'").get()).toMatchObject({ name: 'Keep' });
    sqlite.exec("DELETE FROM brands WHERE id = 'courier_keep'");
  });

  it('keeps existing courier rows when the database is initialized again', () => {
    addShipment('s1', 'o1', 'seller1');
    initializeDatabase();
    expect(count('courier_shipments')).toBe(1);
  });

  it('allows one shipment per seller in an order', () => {
    addShipment('s1', 'o1', 'seller1');
    addShipment('s2', 'o1', 'seller2');
    expect(() => addShipment('s3', 'o1', 'seller1')).toThrow(/UNIQUE/);
  });

  it('allows a new shipment after the previous one is cancelled', () => {
    addShipment('s1', 'o1', 'seller1');
    sqlite.exec("UPDATE courier_shipments SET status = 'cancelled' WHERE id = 's1'");
    addShipment('s2', 'o1', 'seller1');
    expect(count('courier_shipments')).toBe(2);
  });

  it('rejects a reused courier order reference', () => {
    addShipment('s1', 'o1', 'seller1', 'REF-1');
    expect(() => addShipment('s2', 'o2', 'seller1', 'REF-1')).toThrow(/UNIQUE/);
  });

  it('registers each seller once per courier', () => {
    addMerchant('m1', 'seller1');
    expect(() => addMerchant('m2', 'seller1')).toThrow(/UNIQUE/);
  });

  it('rejects repeated tracking events and removes them with their shipment', () => {
    addShipment('s1', 'o1', 'seller1');
    addEvent('e1', 's1');
    expect(() => addEvent('e2', 's1')).toThrow(/UNIQUE/);
    expect(() => addEvent('e3', 'missing')).toThrow(/FOREIGN KEY/);
    sqlite.exec("DELETE FROM courier_shipments WHERE id = 's1'");
    expect(count('courier_shipment_events')).toBe(0);
  });

  it('maps each known thana once per courier', () => {
    sqlite
      .prepare('INSERT OR IGNORE INTO countries (id, name, code, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run('courier_c', 'Courier Test', 'ZZ', NOW, NOW);
    sqlite
      .prepare('INSERT OR IGNORE INTO districts (id, country_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run('courier_d', 'courier_c', 'Courier District', NOW, NOW);
    sqlite
      .prepare('INSERT OR IGNORE INTO thanas (id, district_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run('courier_t', 'courier_d', 'Courier Thana', NOW, NOW);
    addThanaMap('t1', 'courier_t');
    expect(() => addThanaMap('t2', 'courier_t')).toThrow(/UNIQUE/);
    expect(() => addThanaMap('t3', 'missing')).toThrow(/FOREIGN KEY/);
  });
});
