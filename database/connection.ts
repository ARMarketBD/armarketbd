import { buildDatabaseConfig, type ConnectionConfig, type DatabaseDriver } from '../config/database';

/**
 * Resolves which database connection the app should use.
 *
 * This file is intentionally free of side effects (no connection is opened), so it can be
 * imported by drizzle.config.ts, scripts and tests.
 *
 * Drivers whose runtime support has landed. The query layer is still synchronous
 * (node:sqlite), so mysql/pgsql stay off this list until the repository layer is async.
 * See docs/database.md for the roadmap.
 */
export const IMPLEMENTED_DRIVERS: readonly DatabaseDriver[] = ['sqlite'];

export function resolveConnection(env: Record<string, string | undefined> = process.env): ConnectionConfig {
  const config = buildDatabaseConfig(env);
  return config.connections[config.default];
}

export function assertDriverImplemented(connection: ConnectionConfig): void {
  if (!IMPLEMENTED_DRIVERS.includes(connection.driver)) {
    throw new Error(
      `DB_CONNECTION=${connection.driver} is configured, but only ${IMPLEMENTED_DRIVERS.join(', ')} is ` +
        'supported at runtime so far. See docs/database.md.'
    );
  }
}

/** Resolve the active connection and fail early if its driver is not usable yet. */
export function resolveActiveConnection(env: Record<string, string | undefined> = process.env): ConnectionConfig {
  const connection = resolveConnection(env);
  assertDriverImplemented(connection);
  return connection;
}
