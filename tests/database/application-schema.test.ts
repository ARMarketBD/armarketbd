import { describe, expect, it } from 'vitest';
import { getTableName } from 'drizzle-orm';

type TableSchema = Record<string, any>;

const loadDriver = (specifier: string) => import(specifier);

async function openApplicationDatabase() {
  const driver = process.env.DB_CONNECTION ?? 'sqlite';

  if (driver === 'sqlite') {
    const [{ createClient }, { drizzle }, schema] = await Promise.all([
      import('@libsql/client'),
      import('drizzle-orm/libsql'),
      import('../../app/Models/schema'),
    ]);
    const client = createClient({ url: process.env.DB_URL ?? 'file:/tmp/armarket-app-schema.db' });
    await client.execute('PRAGMA foreign_keys = ON');
    return {
      db: drizzle(client, { schema }),
      schema: schema as TableSchema,
      close: async () => client.close(),
    };
  }

  if (driver === 'pgsql') {
    const [{ Pool }, { drizzle }, schema] = await Promise.all([
      loadDriver('pg'),
      import('drizzle-orm/node-postgres'),
      import('../../app/Models/schema.pg'),
    ]);
    const pool = new Pool({
      connectionString: process.env.DB_URL ?? 'postgres://armarket:armarket_test@127.0.0.1:5432/armarket',
    });
    return {
      db: drizzle(pool, { schema }),
      schema: schema as TableSchema,
      close: async () => { await pool.end(); },
    };
  }

  if (driver === 'mysql') {
    const [{ createPool }, { drizzle }, schema] = await Promise.all([
      loadDriver('mysql2/promise'),
      import('drizzle-orm/mysql2'),
      import('../../app/Models/schema.mysql'),
    ]);
    const pool = createPool({
      host: process.env.DB_HOST ?? '127.0.0.1',
      port: Number(process.env.DB_PORT ?? 3306),
      user: process.env.DB_USERNAME ?? 'armarket',
      password: process.env.DB_PASSWORD ?? 'armarket_test',
      database: process.env.DB_DATABASE ?? 'armarket',
      connectionLimit: 5,
      allowPublicKeyRetrieval: true,
      ssl: { rejectUnauthorized: false },
    });
    return {
      db: drizzle(pool, { schema, mode: 'default' }),
      schema: schema as TableSchema,
      close: async () => { await pool.end(); },
    };
  }

  throw new Error(`Unsupported DB_CONNECTION: ${driver}`);
}

describe(`application schema query coverage: ${process.env.DB_CONNECTION ?? 'sqlite'}`, () => {
  it('executes a Drizzle SELECT against every exported application table', async () => {
    const runtime = await openApplicationDatabase();
    try {
      const tables = Object.entries(runtime.schema).map(([exportName, table]) => ({
        exportName,
        table,
        tableName: getTableName(table),
      }));

      expect(tables.length).toBeGreaterThan(0);
      const failures: string[] = [];

      for (const { exportName, table, tableName } of tables) {
        try {
          await (runtime.db as any).select().from(table).limit(1);
        } catch (error) {
          failures.push(`${exportName} (${tableName}): ${error instanceof Error ? error.message : String(error)}`);
        }
      }

      expect(failures, failures.join('\\n')).toEqual([]);
    } finally {
      await runtime.close();
    }
  });
});
