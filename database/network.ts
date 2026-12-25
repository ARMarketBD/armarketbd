import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import { drizzle as drizzleMysql } from 'drizzle-orm/mysql2';
import { Pool } from 'pg';
import mysql, { type Pool as MySqlPool } from 'mysql2/promise';
import type { ConnectionConfig } from '../config/database';
import * as sqliteSchema from '../app/Models/schema';
import * as pgSchema from '../app/Models/schema.pg';
import * as mysqlSchema from '../app/Models/schema.mysql';

export type NetworkDatabase =
  | { driver: 'pgsql'; client: Pool; db: ReturnType<typeof drizzlePg> }
  | { driver: 'mysql'; client: MySqlPool; db: ReturnType<typeof drizzleMysql> };

export function createNetworkDatabase(connection: Exclude<ConnectionConfig, { driver: 'sqlite' }>): NetworkDatabase {
  if (connection.driver === 'pgsql') {
    const client = new Pool({
      host: connection.host,
      port: connection.port,
      database: connection.database,
      user: connection.username,
      password: connection.password,
      ssl: connection.ssl ? { rejectUnauthorized: true } : undefined,
      max: Number(process.env.DB_POOL_MAX || 10),
      idleTimeoutMillis: Number(process.env.DB_POOL_IDLE_TIMEOUT || 30_000),
      connectionTimeoutMillis: Number(process.env.DB_CONNECT_TIMEOUT || 10_000),
    });
    return { driver: 'pgsql', client, db: drizzlePg(client, { schema: pgSchema }) };
  }

  const client = mysql.createPool({
    host: connection.host,
    port: connection.port,
    database: connection.database,
    user: connection.username,
    password: connection.password,
    ssl: connection.ssl ? {} : undefined,
    waitForConnections: true,
    connectionLimit: Number(process.env.DB_POOL_MAX || 10),
    maxIdle: Number(process.env.DB_POOL_MAX_IDLE || 10),
    idleTimeout: Number(process.env.DB_POOL_IDLE_TIMEOUT || 30_000),
    connectTimeout: Number(process.env.DB_CONNECT_TIMEOUT || 10_000),
    enableKeepAlive: true,
  });
  return { driver: 'mysql', client, db: drizzleMysql(client, { schema: mysqlSchema }) };
}

export async function closeNetworkDatabase(database: NetworkDatabase): Promise<void> {
  if (database.driver === 'pgsql') await database.client.end();
  else await database.client.end();
}

/** Schema registry used by dialect-aware migration and introspection tooling. */
export const DATABASE_SCHEMAS = {
  sqlite: sqliteSchema,
  pgsql: pgSchema,
  mysql: mysqlSchema,
} as const;
