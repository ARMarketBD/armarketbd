import path from 'path';
import { describe, it, expect } from 'vitest';
import { buildDatabaseConfig, describeConnection, normalizeDriver } from '../../config/database';
import { assertDriverImplemented, resolveActiveConnection, resolveConnection } from '../../database/connection';
import { DATA_DIR } from '../../config/paths';

describe('database config', () => {
  it('defaults to sqlite at storage/data/sqlite.db (previous behaviour)', () => {
    const config = buildDatabaseConfig({});
    expect(config.default).toBe('sqlite');
    expect(config.connections.sqlite.database).toBe(path.join(DATA_DIR, 'sqlite.db'));
  });

  it('does not read the legacy, previously unused DATABASE_URL', () => {
    const config = buildDatabaseConfig({ DATABASE_URL: 'postgres://u:p@h/db' });
    expect(config.default).toBe('sqlite');
  });

  it('selects a driver from DB_CONNECTION, including aliases', () => {
    expect(buildDatabaseConfig({ DB_CONNECTION: 'pgsql' }).default).toBe('pgsql');
    expect(buildDatabaseConfig({ DB_CONNECTION: 'postgres' }).default).toBe('pgsql');
    expect(buildDatabaseConfig({ DB_CONNECTION: 'PostgreSQL' }).default).toBe('pgsql');
    expect(buildDatabaseConfig({ DB_CONNECTION: 'mariadb' }).default).toBe('mysql');
  });

  it('rejects unknown drivers', () => {
    expect(() => normalizeDriver('oracle')).toThrow(/Unsupported database driver/);
    expect(() => buildDatabaseConfig({ DB_CONNECTION: 'mongodb' })).toThrow(/Unsupported/);
  });

  it('reads individual DB_* values with per-driver default ports', () => {
    const config = buildDatabaseConfig({
      DB_CONNECTION: 'mysql',
      DB_HOST: 'db.internal',
      DB_DATABASE: 'shop',
      DB_USERNAME: 'app',
      DB_PASSWORD: 's3cret',
    });
    expect(config.connections.mysql).toMatchObject({
      driver: 'mysql',
      host: 'db.internal',
      port: 3306,
      database: 'shop',
      username: 'app',
      password: 's3cret',
      ssl: false,
    });
    expect(config.connections.pgsql.port).toBe(5432);
  });

  it('validates DB_PORT', () => {
    expect(() => buildDatabaseConfig({ DB_PORT: 'abc' })).toThrow(/Invalid DB_PORT/);
    expect(() => buildDatabaseConfig({ DB_PORT: '70000' })).toThrow(/Invalid DB_PORT/);
  });

  it('parses DB_URL and infers the driver from its scheme', () => {
    const config = buildDatabaseConfig({ DB_URL: 'postgres://alice:p%40ss@pg.example.com:6543/market' });
    expect(config.default).toBe('pgsql');
    expect(config.connections.pgsql).toMatchObject({
      host: 'pg.example.com',
      port: 6543,
      database: 'market',
      username: 'alice',
      password: 'p@ss',
    });
  });

  it('lets explicit DB_* values override DB_URL parts', () => {
    const config = buildDatabaseConfig({
      DB_URL: 'mysql://a:b@h1:3307/one',
      DB_HOST: 'h2',
      DB_DATABASE: 'two',
    });
    expect(config.connections.mysql).toMatchObject({ host: 'h2', port: 3307, database: 'two' });
  });

  it('rejects a DB_CONNECTION that contradicts the DB_URL scheme', () => {
    expect(() => buildDatabaseConfig({ DB_CONNECTION: 'mysql', DB_URL: 'postgres://u:p@h/db' })).toThrow(
      /does not match/
    );
  });

  it('never leaks the password in errors or descriptions', () => {
    let message = '';
    try {
      buildDatabaseConfig({ DB_URL: 'postgres://u:topsecret@[bad host/db' });
    } catch (err) {
      message = String((err as Error).message);
    }
    expect(message).not.toContain('topsecret');

    const config = buildDatabaseConfig({ DB_CONNECTION: 'pgsql', DB_PASSWORD: 'topsecret' });
    expect(describeConnection(config.connections.pgsql)).not.toContain('topsecret');
  });

  it('resolves sqlite paths from DB_DATABASE and file: URLs against the cwd', () => {
    expect(buildDatabaseConfig({ DB_DATABASE: 'tmp/x.db' }).connections.sqlite.database).toBe(
      path.resolve(process.cwd(), 'tmp/x.db')
    );
    expect(buildDatabaseConfig({ DB_URL: 'file:./storage/data/other.db' }).connections.sqlite.database).toBe(
      path.resolve(process.cwd(), 'storage/data/other.db')
    );
    expect(buildDatabaseConfig({ DB_DATABASE: ':memory:' }).connections.sqlite.database).toBe(':memory:');
  });

  it('SSL flag is opt-in', () => {
    expect(buildDatabaseConfig({ DB_CONNECTION: 'pgsql', DB_SSL: 'true' }).connections.pgsql.ssl).toBe(true);
    expect(buildDatabaseConfig({ DB_CONNECTION: 'pgsql' }).connections.pgsql.ssl).toBe(false);
  });
});

describe('database connection resolution', () => {
  it('resolves the sqlite connection by default', () => {
    const connection = resolveActiveConnection({});
    expect(connection.driver).toBe('sqlite');
  });

  it('fails fast with a clear message for drivers not implemented yet', () => {
    expect(resolveConnection({ DB_CONNECTION: 'pgsql' }).driver).toBe('pgsql');
    expect(() => resolveActiveConnection({ DB_CONNECTION: 'pgsql' })).toThrow(/only sqlite is supported/);
    expect(() => assertDriverImplemented(resolveConnection({ DB_CONNECTION: 'mysql' }))).toThrow(
      /docs\/database\.md/
    );
  });
});
