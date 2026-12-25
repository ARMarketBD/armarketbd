import { buildDatabaseConfig, type ConnectionConfig, type DatabaseDriver } from '../config/database';

/**
 * Resolves which database connection the app should use.
 *
 * This file is intentionally free of side effects (no connection is opened), so it can be
 * imported by drizzle.config.ts, scripts and tests.
 */
export function resolveConnection(env: Record<string, string | undefined> = process.env): ConnectionConfig {
  const config = buildDatabaseConfig(env);
  return config.connections[config.default];
}
