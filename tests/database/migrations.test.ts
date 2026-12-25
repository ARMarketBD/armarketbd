import fs from 'fs';
import os from 'os';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import { getTableName } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import type { NetworkConnectionConfig } from '../../config/database';
import { resolveConnection } from '../../database/connection';
import { activeSchema, database, initializeDatabase } from '../../database/drizzle';
import { DatabaseClient } from '../../database/client';
import { DatabaseError } from '../../database/errors';
import { createSqliteEngine } from '../../database/sqliteEngine';
import { createNetworkDatabase, type NetworkDatabase } from '../../database/network';
import { initializeSqliteSchema } from '../../database/sqliteSchema';
import { createTestDatabase } from '../../database/testDatabase';
import { generateDialectSchemas } from '../../scripts/generate-dialect-schemas';

const ROOT = path.resolve(__dirname, '../..');
const configured = resolveConnection();
const open: NetworkDatabase[] = [];
const folders: string[] = [];

afterAll(async () => {
  for (const connection of open) await connection.close();
  for (const folder of folders) fs.rmSync(folder, { recursive: true, force: true });
});

const temporaryFolder = () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'armarket-migrations-'));
  folders.push(folder);
  return folder;
};

async function emptyDatabase() {
  const engine = createNetworkDatabase(await createTestDatabase(configured as NetworkConnectionConfig));
  open.push(engine);
  return { engine, client: new DatabaseClient(() => engine) };
}

/** The migrations as they were before the newest one, which is what an existing installation has. */
function olderMigrations(count: number): string {
  const source = path.join(ROOT, 'database/migrations', configured.driver);
  const folder = temporaryFolder();
  fs.cpSync(source, folder, { recursive: true });
  const journalFile = path.join(folder, 'meta/_journal.json');
  const journal = JSON.parse(fs.readFileSync(journalFile, 'utf-8'));
  journal.entries = journal.entries.slice(0, count);
  fs.writeFileSync(journalFile, JSON.stringify(journal));
  return folder;
}

describe('schema files', () => {
  it('match the generator, so nobody edited them by hand or forgot to run it', () => {
    for (const [file, content] of Object.entries(generateDialectSchemas())) {
      expect(fs.readFileSync(path.join(ROOT, 'app/Models', file), 'utf-8')).toBe(content);
    }
  });

  it('have the same migrations for PostgreSQL and MySQL', () => {
    const names = (driver: string) =>
      JSON.parse(fs.readFileSync(path.join(ROOT, 'database/migrations', driver, 'meta/_journal.json'), 'utf-8')).entries.map((entry: any) => entry.tag);
    expect(names('pgsql')).toEqual(names('mysql'));
    for (const driver of ['pgsql', 'mysql']) {
      for (const name of names(driver)) expect(fs.existsSync(path.join(ROOT, 'database/migrations', driver, `${name}.sql`))).toBe(true);
    }
  });
});

describe(`installed tables on ${database.dialect}`, () => {
  it('have exactly the columns that the schema describes', async () => {
    for (const table of Object.values(activeSchema)) {
      const name = getTableName(table);
      const rows =
        database.dialect === 'sqlite'
          ? await database.prepare(`PRAGMA table_info('${name}')`).all()
          : await database
              .prepare(`SELECT column_name AS name FROM information_schema.columns WHERE table_name = ? AND table_schema = ${database.dialect === 'pgsql' ? 'current_schema()' : 'DATABASE()'}`)
              .all(name);
      const expected = Object.values(table as Record<string, any>).filter((column) => column?.name && column?.table).map((column) => column.name);
      expect(rows.map((row) => row.name).sort(), name).toEqual([...new Set(expected)].sort());
    }
  });

  it('keep their rows when the app starts again', async () => {
    await database.exec("INSERT INTO brands (id, name, slug) VALUES ('kept', 'Kept', 'kept')");
    const count = async () => (await database.prepare('SELECT COUNT(*) AS n FROM homepage_banners').get()).n;
    const banners = await count();
    await initializeDatabase();
    await Promise.all([initializeDatabase(), initializeDatabase()]);
    expect(await database.prepare("SELECT name FROM brands WHERE id = 'kept'").get()).toEqual({ name: 'Kept' });
    expect(await count()).toBe(banners);
    await database.exec("DELETE FROM brands WHERE id = 'kept'");
  });
});

describe.runIf(configured.driver !== 'sqlite')('versioned migrations', () => {
  it('build an empty database, and do nothing the second time', async () => {
    const { engine, client } = await emptyDatabase();
    await engine.migrate();
    await engine.migrate();
    for (const table of Object.values(activeSchema)) {
      await expect(client.prepare(`SELECT COUNT(*) AS n FROM ${getTableName(table)}`).get()).resolves.toBeDefined();
    }
  });

  it('upgrade an existing installation without changing its data', async () => {
    const { engine, client } = await emptyDatabase();
    await engine.migrate(olderMigrations(1));
    expect(await client.prepare('SELECT * FROM homepage_banners').all()).toEqual([]);
    await client.exec("INSERT INTO brands (id, name, slug) VALUES ('old', 'Old', 'old')");

    await engine.migrate();

    expect((await client.prepare('SELECT COUNT(*) AS n FROM homepage_banners').get()).n).toBeGreaterThan(0);
    expect(await client.prepare('SELECT id, name FROM brands').all()).toEqual([{ id: 'old', name: 'Old' }]);
  });

  it('are applied once when two app processes start together', async () => {
    const connection = await createTestDatabase(configured as NetworkConnectionConfig);
    const [first, second] = [createNetworkDatabase(connection), createNetworkDatabase(connection)];
    open.push(first, second);
    await Promise.all([first.migrate(), second.migrate()]);
    const client = new DatabaseClient(() => first);
    expect((await client.prepare('SELECT COUNT(*) AS n FROM homepage_banners').get()).n).toBe(5);
  });

  it('stop with instructions when the tables exist but were not made by migrations', async () => {
    const { engine, client } = await emptyDatabase();
    await client.exec('CREATE TABLE users (id VARCHAR(20) PRIMARY KEY)');
    await expect(engine.migrate()).rejects.toThrow(/docs\/database\.md/);
  });

  it('lock across processes, so two servers never spend the same balance', async () => {
    const connection = await createTestDatabase(configured as NetworkConnectionConfig);
    const engines = [createNetworkDatabase(connection), createNetworkDatabase(connection)];
    open.push(...engines);
    await engines[0].migrate();
    const servers = engines.map((engine) => new DatabaseClient(() => engine));
    await servers[0].exec("INSERT INTO platform_expenses (id, category, title, amount, expense_date, created_at, updated_at) VALUES ('balance', 'other', 'b', 5, '2026-01-01', '', '')");
    const spend = (server: DatabaseClient) =>
      server.transaction(async () => {
        const { amount } = await server.prepare("SELECT amount FROM platform_expenses WHERE id = 'balance'").get();
        if (amount < 1) return false;
        await server.prepare("UPDATE platform_expenses SET amount = ? WHERE id = 'balance'").run(amount - 1);
        return true;
      });
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => spend(servers[i % 2])));
    expect(results.filter(Boolean)).toHaveLength(5);
  });
});

describe.runIf(configured.driver !== 'sqlite')('lost connections', () => {
  it('fail the transaction they interrupt, and are replaced for the next query', async () => {
    const connection = await createTestDatabase(configured as NetworkConnectionConfig);
    const [appEngine, adminEngine] = [createNetworkDatabase(connection), createNetworkDatabase(connection)];
    open.push(appEngine, adminEngine);
    const app = new DatabaseClient(() => appEngine);
    const admin = new DatabaseClient(() => adminEngine);
    await app.exec('CREATE TABLE probe (id INTEGER PRIMARY KEY)');

    const dropConnections = async () => {
      if (configured.driver === 'pgsql') {
        await admin.prepare('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()').all();
      } else {
        const own = 'SELECT id FROM information_schema.processlist WHERE db = DATABASE() AND id <> CONNECTION_ID()';
        for (const { id } of await admin.prepare(own).all()) await admin.exec(`KILL ${id}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    };

    await dropConnections();
    await app.prepare('INSERT INTO probe (id) VALUES (1)').run();

    await expect(
      app.transaction(async () => {
        await app.prepare('INSERT INTO probe (id) VALUES (2)').run();
        await dropConnections();
        await app.prepare('INSERT INTO probe (id) VALUES (3)').run();
      })
    ).rejects.toMatchObject({ kind: 'connection' });

    await app.transaction(() => app.prepare('INSERT INTO probe (id) VALUES (4)').run());
    expect((await app.prepare('SELECT id FROM probe ORDER BY id').all()).map((row) => row.id)).toEqual([1, 4]);
  });
});

describe.runIf(configured.driver !== 'sqlite')('the write lock', () => {
  const twoServers = async () => {
    const connection = await createTestDatabase(configured as NetworkConnectionConfig);
    const engines = [createNetworkDatabase(connection), createNetworkDatabase(connection)];
    open.push(...engines);
    return engines.map((engine) => new DatabaseClient(() => engine));
  };

  it('gives up with an error when another server holds it too long, then works again', async () => {
    process.env.DB_LOCK_TIMEOUT = '1000';
    const [first, second] = await twoServers().finally(() => delete process.env.DB_LOCK_TIMEOUT);
    await first.transaction(async () => {
      await expect(second.transaction(async () => 'never')).rejects.toBeInstanceOf(DatabaseError);
    });
    expect(await second.transaction(async () => 'free')).toBe('free');
  });

  it('is free again after a transaction fails', async () => {
    const [first, second] = await twoServers();
    await first.transaction(() => first.prepare('SELECT * FROM missing_table').all()).catch(() => {});
    expect(await second.transaction(async () => 'free')).toBe('free');
  });
});

describe('SQLite files from older versions', () => {
  it('get the tables and columns they lack and keep their data', () => {
    const sqlite = new DatabaseSync(path.join(temporaryFolder(), 'old.db'));
    initializeSqliteSchema(sqlite);
    sqlite.exec(`
      INSERT INTO brands (id, name, slug) VALUES ('old', 'Old', 'old');
      DROP TABLE homepage_banners; DROP TABLE trending_metrics; DROP TABLE seller_deduction_records;
      ALTER TABLE communication_settings DROP COLUMN sms_username;
    `);
    initializeSqliteSchema(sqlite);
    initializeSqliteSchema(sqlite);
    const tables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row: any) => row.name);
    expect(tables).toEqual(expect.arrayContaining(['homepage_banners', 'trending_metrics', 'seller_deduction_records']));
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('communication_settings') WHERE name = 'sms_username'").get()).toMatchObject({ n: 1 });
    expect(sqlite.prepare('SELECT id, name FROM brands').all().map((row: any) => row.name)).toEqual(['Old']);
    sqlite.close();
  });
});

describe('a damaged SQLite file', () => {
  it('stops the app and stays exactly as it was, with its -wal file', () => {
    const file = path.join(temporaryFolder(), 'damaged.db');
    fs.writeFileSync(file, 'not a database, but maybe the only copy '.repeat(200));
    fs.writeFileSync(`${file}-wal`, 'recent changes');
    const before = fs.readFileSync(file);
    expect(() => createSqliteEngine(file)).toThrow(/was not changed or replaced.*docs\/database\.md/);
    expect(fs.readFileSync(file).equals(before)).toBe(true);
    expect(fs.readFileSync(`${file}-wal`, 'utf-8')).toBe('recent changes');
  });
});
