import path from 'path';
import { DATA_DIR } from './paths';

/**
 * Database configuration (Laravel-style).
 *
 * Pick the active connection with a single env variable:
 *
 *   DB_CONNECTION=sqlite   (default)
 *   DB_CONNECTION=mysql    (also accepts "mariadb")
 *   DB_CONNECTION=pgsql    (also accepts "postgres" / "postgresql")
 *
 * Then either set the individual values (DB_HOST, DB_PORT, DB_DATABASE,
 * DB_USERNAME, DB_PASSWORD) or a single DB_URL such as
 * `postgres://user:pass@host:5432/name` or `mysql://user:pass@host/name`.
 * With no DB_CONNECTION, the driver is inferred from the DB_URL scheme.
 *
 * This module is pure: it only reads the env it is given and opens no connection.
 */

export const SUPPORTED_DRIVERS = ['sqlite', 'mysql', 'pgsql'] as const;
export type DatabaseDriver = (typeof SUPPORTED_DRIVERS)[number];

export interface SqliteConnectionConfig {
  driver: 'sqlite';
  /** Absolute path to the database file, or `:memory:`. */
  database: string;
}

export interface NetworkConnectionConfig {
  driver: 'mysql' | 'pgsql';
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  /** Require TLS (DB_SSL=true). */
  ssl: boolean;
  /** Check the server certificate. Only DB_SSL_VERIFY=false turns this off. */
  sslVerify: boolean;
}

export type ConnectionConfig = SqliteConnectionConfig | NetworkConnectionConfig;

export interface DatabaseConfig {
  default: DatabaseDriver;
  connections: {
    sqlite: SqliteConnectionConfig;
    mysql: NetworkConnectionConfig;
    pgsql: NetworkConnectionConfig;
  };
}

type Env = Record<string, string | undefined>;

const DRIVER_ALIASES: Record<string, DatabaseDriver> = {
  sqlite: 'sqlite',
  sqlite3: 'sqlite',
  file: 'sqlite',
  mysql: 'mysql',
  mariadb: 'mysql',
  pgsql: 'pgsql',
  postgres: 'pgsql',
  postgresql: 'pgsql',
};

const DEFAULT_PORTS = { mysql: 3306, pgsql: 5432 } as const;

export function normalizeDriver(value: string | undefined): DatabaseDriver | undefined {
  const key = value?.trim().toLowerCase().replace(/:$/, '');
  if (!key) return undefined;
  const driver = DRIVER_ALIASES[key];
  if (!driver) {
    throw new Error(
      `Unsupported database driver "${value}". Use one of: ${SUPPORTED_DRIVERS.join(', ')}.`
    );
  }
  return driver;
}

function readBool(value: string | undefined): boolean {
  return ['1', 'true', 'yes', 'on'].includes((value ?? '').trim().toLowerCase());
}

function readPort(value: string | undefined, fallback: number): number {
  if (!value?.trim()) return fallback;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid DB_PORT "${value}". Expected an integer between 1 and 65535.`);
  }
  return port;
}

interface ParsedUrl {
  driver: DatabaseDriver;
  sqlitePath?: string;
  host?: string;
  port?: string;
  database?: string;
  username?: string;
  password?: string;
}

function parseDbUrl(raw: string): ParsedUrl {
  const value = raw.trim();
  const scheme = /^([a-z0-9+.-]+):/i.exec(value)?.[1];
  const driver = normalizeDriver(scheme);
  if (!driver) {
    throw new Error('DB_URL must start with a scheme such as postgres://, mysql:// or file:.');
  }
  if (driver === 'sqlite') {
    // file:./storage/data/sqlite.db, file:/abs/path.db, sqlite::memory:
    const sqlitePath = value.replace(/^[a-z0-9+.-]+:(\/\/)?/i, '');
    return { driver, sqlitePath };
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    // Never echo the URL back: it may contain a password.
    throw new Error('DB_URL is not a valid URL.');
  }
  return {
    driver,
    host: url.hostname || undefined,
    port: url.port || undefined,
    database: decodeURIComponent(url.pathname.replace(/^\//, '')) || undefined,
    username: url.username ? decodeURIComponent(url.username) : undefined,
    password: url.password ? decodeURIComponent(url.password) : undefined,
  };
}

function buildNetworkConnection(
  driver: 'mysql' | 'pgsql',
  env: Env,
  parsed?: ParsedUrl
): NetworkConnectionConfig {
  const fromUrl = parsed && parsed.driver === driver ? parsed : undefined;
  return {
    driver,
    host: env.DB_HOST?.trim() || fromUrl?.host || '127.0.0.1',
    port: readPort(env.DB_PORT || fromUrl?.port, DEFAULT_PORTS[driver]),
    database: env.DB_DATABASE?.trim() || fromUrl?.database || 'armarket',
    username: env.DB_USERNAME?.trim() || fromUrl?.username || (driver === 'mysql' ? 'root' : 'postgres'),
    password: env.DB_PASSWORD ?? fromUrl?.password ?? '',
    ssl: readBool(env.DB_SSL),
    sslVerify: env.DB_SSL_VERIFY?.trim().toLowerCase() !== 'false',
  };
}

function resolveSqlitePath(env: Env, parsed?: ParsedUrl): string {
  const fromUrl = parsed?.driver === 'sqlite' ? parsed.sqlitePath : undefined;
  const raw = env.DB_PATH?.trim() || env.DB_DATABASE?.trim() || fromUrl || '';
  if (!raw) return path.join(DATA_DIR, 'sqlite.db');
  if (raw === ':memory:') return raw;
  return path.resolve(process.cwd(), raw);
}

export function buildDatabaseConfig(env: Env = process.env): DatabaseConfig {
  const rawUrl = env.DB_URL?.trim();
  const parsed = rawUrl ? parseDbUrl(rawUrl) : undefined;
  const explicit = normalizeDriver(env.DB_CONNECTION);

  if (explicit && parsed && explicit !== parsed.driver) {
    throw new Error(
      `DB_CONNECTION=${explicit} does not match the DB_URL scheme (${parsed.driver}). Fix one of them.`
    );
  }

  return {
    default: explicit ?? parsed?.driver ?? 'sqlite',
    connections: {
      sqlite: { driver: 'sqlite', database: resolveSqlitePath(env, parsed) },
      mysql: buildNetworkConnection('mysql', env, parsed),
      pgsql: buildNetworkConnection('pgsql', env, parsed),
    },
  };
}

/** One-line description that is safe to log (never includes the password). */
export function describeConnection(connection: ConnectionConfig): string {
  if (connection.driver === 'sqlite') return `sqlite:${connection.database}`;
  return `${connection.driver}://${connection.username}@${connection.host}:${connection.port}/${connection.database}`;
}

const databaseConfig = buildDatabaseConfig();
export default databaseConfig;
