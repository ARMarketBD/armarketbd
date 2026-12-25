import type { NetworkConnectionConfig } from '../config/database';

/**
 * Test-only databases. Each test file gets a new, empty database next to the configured one, so tests
 * never read or change the configured database. tests/globalSetup.ts drops them after the run.
 */
export const TEST_DATABASE_PREFIX = 'armarket_vitest_';

type Admin = { run(sql: string): Promise<void>; names(): Promise<string[]>; end(): Promise<void> };

async function connectAdmin(connection: NetworkConnectionConfig): Promise<Admin> {
  const { host, port, database, username: user, password } = connection;
  const ssl = connection.ssl ? { rejectUnauthorized: connection.sslVerify } : undefined;
  if (connection.driver === 'pgsql') {
    const { default: pg } = await import('pg');
    const client = new pg.Client({ host, port, database, user, password, ssl });
    await client.connect();
    return {
      run: async (sql) => void (await client.query(sql)),
      names: async () =>
        (await client.query('SELECT datname AS name FROM pg_database WHERE starts_with(datname, $1)', [TEST_DATABASE_PREFIX])).rows.map((row) => row.name),
      end: () => client.end(),
    };
  }
  const { default: mysql } = await import('mysql2/promise');
  const client = await mysql.createConnection({ host, port, database, user, password, ssl });
  return {
    run: async (sql) => void (await client.query(sql)),
    names: async () => {
      const [rows] = await client.query('SELECT schema_name AS name FROM information_schema.schemata WHERE LEFT(schema_name, ?) = ?', [
        TEST_DATABASE_PREFIX.length,
        TEST_DATABASE_PREFIX,
      ]);
      return (rows as Array<{ name: string }>).map((row) => row.name);
    },
    end: () => client.end(),
  };
}

export async function createTestDatabase(connection: NetworkConnectionConfig): Promise<NetworkConnectionConfig> {
  const run = process.env.AR_TEST_RUN_ID || 'local';
  const name = `${TEST_DATABASE_PREFIX}${run}_${process.pid}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const admin = await connectAdmin(connection);
  try {
    await admin.run(`CREATE DATABASE ${name}`);
  } finally {
    await admin.end();
  }
  return { ...connection, database: name };
}

/** Drops the databases of one test run only, so parallel runs do not disturb each other. */
export async function dropTestDatabases(connection: NetworkConnectionConfig, run: string): Promise<void> {
  const admin = await connectAdmin(connection);
  try {
    for (const name of await admin.names()) {
      if (!name.startsWith(`${TEST_DATABASE_PREFIX}${run}_`) || !/^\w+$/.test(name)) continue;
      await admin.run(`DROP DATABASE IF EXISTS ${name}${connection.driver === 'pgsql' ? ' WITH (FORCE)' : ''}`);
    }
  } finally {
    await admin.end();
  }
}
