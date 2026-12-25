import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import { migrate as migratePg } from 'drizzle-orm/node-postgres/migrator';
import { drizzle as drizzleMysql } from 'drizzle-orm/mysql2';
import { migrate as migrateMysql } from 'drizzle-orm/mysql2/migrator';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import mysql, { type PoolConnection, type RowDataPacket } from 'mysql2/promise';
import type { NetworkConnectionConfig } from '../config/database';
import * as pgSchema from '../app/Models/schema.pg';
import * as mysqlSchema from '../app/Models/schema.mysql';
import type { EngineAdapter, QueryParameter, QueryResult, Session, TransactionSession } from './client';
import type { CompiledQuery } from './dialect';
import { DatabaseError, isUniqueViolation } from './errors';

export interface NetworkDatabase extends EngineAdapter {
  /** Drizzle instance for this engine. */
  readonly drizzle: any;
  /** Applies the versioned migrations that this database does not have yet. */
  migrate(migrationsFolder?: string): Promise<void>;
}

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');
/** Any fixed number works, as long as every app process uses the same one. */
const WRITE_LOCK = 7_700_001;
const MIGRATION_LOCK = 7_700_002;

function readLimit(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

const poolSettings = () => ({
  max: readLimit('DB_POOL_MAX', 10),
  idleTimeout: readLimit('DB_POOL_IDLE_TIMEOUT', 30_000),
  connectTimeout: readLimit('DB_CONNECT_TIMEOUT', 10_000),
  lockTimeout: Math.ceil(readLimit('DB_LOCK_TIMEOUT', 60_000)),
});

/** DB_SSL_VERIFY=false accepts a self-signed server certificate. Verification stays on by default. */
const tls = (connection: NetworkConnectionConfig) =>
  connection.ssl ? { rejectUnauthorized: connection.sslVerify !== false } : undefined;

function explainMigrationFailure(err: any): Error {
  const code = String(err?.cause?.code ?? err?.code ?? '');
  if (code === '42P07' || code === 'ER_TABLE_EXISTS_ERROR') {
    return new DatabaseError(
      'other',
      'This database already has application tables but no migration history, so it was not created by this app\'s ' +
        'migrations. Use an empty database, or see "Adopting an existing schema" in docs/database.md.',
      { code, cause: err }
    );
  }
  return err;
}

// --- PostgreSQL ---------------------------------------------------------------------------------

/** Counts and sums arrive as strings by default. The app expects numbers, as SQLite returns. */
const pgTypes = {
  getTypeParser(oid: number, format?: any): any {
    const isWideNumber = oid === pg.types.builtins.INT8 || oid === pg.types.builtins.NUMERIC;
    return isWideNumber && format !== 'binary' ? Number : pg.types.getTypeParser(oid, format);
  },
};

/** PostgreSQL text cannot hold a null character. Refuse it, because removing it would change the user's data. */
function rejectNullCharacters(params: QueryParameter[]): void {
  const index = params.findIndex((value) => typeof value === 'string' && value.includes('\u0000'));
  if (index !== -1) throw new DatabaseError('other', `Query parameter ${index + 1} contains a null character, which PostgreSQL cannot store.`);
}

async function queryPostgres(target: pg.Pool | pg.PoolClient, query: CompiledQuery, params: QueryParameter[]): Promise<QueryResult> {
  rejectNullCharacters(params);
  const result = await target.query(query.sql, params);
  return { rows: result.rows, changes: result.rowCount ?? 0 };
}

export class PostgresTransaction implements TransactionSession {
  constructor(private readonly client: pg.PoolClient) {}

  /**
   * One failed statement makes PostgreSQL refuse the rest of the transaction. The other engines undo just
   * that statement, and this code relies on it, so each statement gets its own savepoint.
   */
  async query(query: CompiledQuery, params: QueryParameter[]): Promise<QueryResult> {
    if (/^\s*(SAVEPOINT|RELEASE|ROLLBACK)\b/i.test(query.sql)) return queryPostgres(this.client, query, params);
    await this.client.query('SAVEPOINT statement');
    try {
      const result = await queryPostgres(this.client, query, params);
      await this.client.query('RELEASE SAVEPOINT statement');
      return result;
    } catch (err) {
      await this.client.query('ROLLBACK TO SAVEPOINT statement').catch(() => {});
      throw err;
    }
  }

  async commit(): Promise<void> {
    await this.finish('COMMIT');
  }

  async rollback(): Promise<void> {
    await this.finish('ROLLBACK');
  }

  private async finish(statement: 'COMMIT' | 'ROLLBACK'): Promise<void> {
    try {
      const { command } = await this.client.query(statement);
      // PostgreSQL answers COMMIT with ROLLBACK, and no error, when the transaction had already failed.
      if (command !== statement) throw new DatabaseError('other', 'The database rolled the transaction back instead of saving it.');
      this.client.release();
    } catch (err) {
      // Unknown state: drop the connection instead of returning it to the pool.
      this.client.release(true);
      throw err;
    }
  }
}

function createPostgres(connection: NetworkConnectionConfig): NetworkDatabase {
  const settings = poolSettings();
  const pool = new pg.Pool({
    host: connection.host,
    port: connection.port,
    database: connection.database,
    user: connection.username,
    password: connection.password,
    ssl: tls(connection),
    max: settings.max,
    idleTimeoutMillis: settings.idleTimeout,
    connectionTimeoutMillis: settings.connectTimeout,
    keepAlive: true,
    types: pgTypes,
  });
  // A lost connection is also reported as an event, which stops the process when nobody listens. The pool
  // covers idle connections only, so connections in use need their own listener. Their query rejects too.
  pool.on('error', (err) => console.warn('[Database] Idle PostgreSQL connection closed:', err.message));
  pool.on('connect', (client) => void client.on('error', () => {}));
  const drizzle = drizzlePg(pool, { schema: pgSchema });

  return {
    dialect: 'pgsql',
    singleConnection: false,
    drizzle,
    session: { query: (query, params) => queryPostgres(pool, query, params) },
    async begin() {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(`SET LOCAL lock_timeout = ${settings.lockTimeout}`);
        await client.query('SELECT pg_advisory_xact_lock($1)', [WRITE_LOCK]);
      } catch (err) {
        client.release(true);
        throw err;
      }
      return new PostgresTransaction(client);
    },
    async ping() {
      await pool.query('SELECT 1');
    },
    async close() {
      await pool.end();
    },
    async migrate(migrationsFolder = path.join(MIGRATIONS_DIR, 'pgsql')) {
      const client = await pool.connect();
      try {
        // Two app processes may start together. The second waits, then finds nothing to do.
        await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK]);
        await migratePg(drizzlePg(client), { migrationsFolder });
      } catch (err) {
        throw explainMigrationFailure(err);
      } finally {
        await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK]).catch(() => {});
        client.release();
      }
    },
  };
}

// --- MySQL --------------------------------------------------------------------------------------

/** Reads committed data like PostgreSQL, joins text with ||, and refuses values that do not fit. */
const MYSQL_SESSION =
  "SET SESSION sql_mode = 'STRICT_ALL_TABLES,PIPES_AS_CONCAT,ANSI_QUOTES,ONLY_FULL_GROUP_BY,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION', " +
  'SESSION transaction_isolation = \'READ-COMMITTED\'';

async function queryMysql(target: PoolConnection, query: CompiledQuery, params: QueryParameter[]): Promise<QueryResult> {
  try {
    const [result] = await target.query(query.sql, params);
    if (Array.isArray(result)) return { rows: result as RowDataPacket[], changes: 0 };
    return { rows: [], changes: query.isUpsert ? Math.min(result.affectedRows, 1) : result.affectedRows };
  } catch (err) {
    if (query.ignoreDuplicates && isUniqueViolation(err)) return { rows: [], changes: 0 };
    if (query.isUpsert && (err as any)?.code === 'ER_BAD_NULL_ERROR') {
      throw new DatabaseError('unique', `UNIQUE constraint failed: ${(err as Error).message}`, { cause: err });
    }
    throw err;
  }
}

export class MysqlTransaction implements TransactionSession {
  constructor(private readonly client: PoolConnection, private readonly lockName: string) {}

  query(query: CompiledQuery, params: QueryParameter[]): Promise<QueryResult> {
    return queryMysql(this.client, query, params);
  }

  async commit(): Promise<void> {
    await this.finish('COMMIT');
  }

  async rollback(): Promise<void> {
    await this.finish('ROLLBACK');
  }

  private async finish(statement: string): Promise<void> {
    try {
      await this.client.query(statement);
    } catch (err) {
      this.client.destroy();
      throw err;
    }
    // The transaction is finished, so a failure here must not report it as failed. Closing the connection frees the lock.
    try {
      const [rows] = await this.client.query<RowDataPacket[]>('SELECT RELEASE_LOCK(?) AS released', [this.lockName]);
      if (Number(rows[0]?.released) !== 1) throw new Error('The lock was not held.');
      this.client.release();
    } catch {
      this.client.destroy();
    }
  }
}

function createMysql(connection: NetworkConnectionConfig): NetworkDatabase {
  const settings = poolSettings();
  const pool = mysql.createPool({
    host: connection.host,
    port: connection.port,
    database: connection.database,
    user: connection.username,
    password: connection.password,
    ssl: tls(connection),
    waitForConnections: true,
    connectionLimit: settings.max,
    maxIdle: settings.max,
    idleTimeout: settings.idleTimeout,
    connectTimeout: settings.connectTimeout,
    enableKeepAlive: true,
    charset: 'utf8mb4_0900_bin',
    decimalNumbers: true,
  });
  const ready = new WeakSet<object>();
  // Lock names are shared by the whole server, so they include the database name (64 characters at most).
  const lockName = (id: number) => `${id}:${connection.database}`.slice(0, 64);

  const connect = async (): Promise<PoolConnection> => {
    const client = await pool.getConnection();
    const raw = (client as any).connection ?? client;
    if (!ready.has(raw)) {
      try {
        await client.query(MYSQL_SESSION);
      } catch (err) {
        client.destroy();
        throw err;
      }
      ready.add(raw);
    }
    return client;
  };
  const withConnection = async <T>(work: (client: PoolConnection) => Promise<T>): Promise<T> => {
    const client = await connect();
    try {
      return await work(client);
    } finally {
      client.release();
    }
  };
  const lock = async (client: PoolConnection, name: string, seconds: number) => {
    const [rows] = await client.query<RowDataPacket[]>('SELECT GET_LOCK(?, ?) AS acquired', [name, seconds]);
    if (Number(rows[0]?.acquired) !== 1) throw new DatabaseError('other', 'Timed out waiting for the database write lock.');
  };

  return {
    dialect: 'mysql',
    singleConnection: false,
    drizzle: drizzleMysql(pool, { schema: mysqlSchema, mode: 'default' }),
    session: { query: (query, params) => withConnection((client) => queryMysql(client, query, params)) } satisfies Session,
    async begin() {
      const client = await connect();
      try {
        await lock(client, lockName(WRITE_LOCK), Math.ceil(settings.lockTimeout / 1000));
        await client.query('START TRANSACTION');
      } catch (err) {
        client.destroy();
        throw err;
      }
      return new MysqlTransaction(client, lockName(WRITE_LOCK));
    },
    async ping() {
      await withConnection((client) => client.query('SELECT 1'));
    },
    async close() {
      await pool.end();
    },
    async migrate(migrationsFolder = path.join(MIGRATIONS_DIR, 'mysql')) {
      const client = await connect();
      try {
        await lock(client, lockName(MIGRATION_LOCK), 300);
        await migrateMysql(drizzleMysql(client as any), { migrationsFolder });
      } catch (err) {
        throw explainMigrationFailure(err);
      } finally {
        await client.query('SELECT RELEASE_LOCK(?)', [lockName(MIGRATION_LOCK)]).catch(() => {});
        client.release();
      }
    },
  };
}

export function createNetworkDatabase(connection: NetworkConnectionConfig): NetworkDatabase {
  return connection.driver === 'pgsql' ? createPostgres(connection) : createMysql(connection);
}
