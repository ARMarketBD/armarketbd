import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DATA_DIR } from '../../config/paths';
import {
  buildDatabaseConfig,
  describeConnection,
  normalizeDriver,
  SUPPORTED_DRIVERS,
} from '../../config/database';

describe('database configuration', () => {
  it('defaults to the existing SQLite database path', () => {
    const config = buildDatabaseConfig({});
    expect(config.default).toBe('sqlite');
    expect(config.connections.sqlite).toEqual({
      driver: 'sqlite',
      database: path.join(DATA_DIR, 'sqlite.db'),
    });
  });

  it.each([
    ['sqlite', 'sqlite'], ['sqlite3', 'sqlite'], ['file:', 'sqlite'],
    ['mysql', 'mysql'], ['mariadb', 'mysql'],
    ['pgsql', 'pgsql'], ['postgres', 'pgsql'], ['postgresql', 'pgsql'],
  ])('normalizes %s to %s', (input, expected) => {
    expect(normalizeDriver(input)).toBe(expected);
  });

  it('exposes only the supported driver names', () => {
    expect(SUPPORTED_DRIVERS).toEqual(['sqlite', 'mysql', 'pgsql']);
    expect(normalizeDriver(undefined)).toBeUndefined();
    expect(normalizeDriver('  ')).toBeUndefined();
  });

  it('uses SQLite when DB_CONNECTION is empty', () => {
    expect(buildDatabaseConfig({ DB_CONNECTION: '' }).default).toBe('sqlite');
  });

  it.each(['oracle', 'mongodb', 'redis'])('rejects unsupported driver %j', (driver) => {
    expect(() => buildDatabaseConfig({ DB_CONNECTION: driver })).toThrow(/Unsupported database driver/);
  });

  it('ignores the legacy DATABASE_URL and does not silently switch databases', () => {
    expect(buildDatabaseConfig({ DATABASE_URL: 'postgres://user:pass@host/db' }).default).toBe('sqlite');
  });

  it.each([['mysql', 3306], ['mariadb', 3306], ['pgsql', 5432], ['postgres', 5432]])(
    'applies the default port for %s', (driver, port) => {
      const config = buildDatabaseConfig({ DB_CONNECTION: driver });
      const connection = driver === 'mysql' || driver === 'mariadb'
        ? config.connections.mysql : config.connections.pgsql;
      expect(connection.port).toBe(port);
    },
  );

  it('reads every individual network connection setting', () => {
    const config = buildDatabaseConfig({
      DB_CONNECTION: 'mysql', DB_HOST: 'db.internal', DB_PORT: '3307',
      DB_DATABASE: 'market', DB_USERNAME: 'market_user', DB_PASSWORD: 'secret', DB_SSL: 'yes',
    });
    expect(config.connections.mysql).toEqual({
      driver: 'mysql', host: 'db.internal', port: 3307, database: 'market',
      username: 'market_user', password: 'secret', ssl: true, sslVerify: true,
    });
  });

  it.each(['0', 'false', 'no', 'off', ''])('treats DB_SSL=%j as disabled', (value) => {
    expect(buildDatabaseConfig({ DB_CONNECTION: 'pgsql', DB_SSL: value }).connections.pgsql.ssl).toBe(false);
  });

  it.each(['1', 'true', 'yes', 'on', 'TRUE'])('treats DB_SSL=%j as enabled', (value) => {
    expect(buildDatabaseConfig({ DB_CONNECTION: 'pgsql', DB_SSL: value }).connections.pgsql.ssl).toBe(true);
  });

  it.each(['0', '-1', '65536', '1.5', 'abc', '12x'])('rejects invalid DB_PORT=%s', (port) => {
    expect(() => buildDatabaseConfig({ DB_PORT: port })).toThrow(/Invalid DB_PORT/);
  });

  it.each(['1', '3306', '5432', '65535'])('accepts valid DB_PORT=%s', (port) => {
    expect(buildDatabaseConfig({ DB_CONNECTION: 'mysql', DB_PORT: port }).connections.mysql.port).toBe(Number(port));
  });

  it('infers the driver and parses credentials from DB_URL', () => {
    const config = buildDatabaseConfig({ DB_URL: 'postgres://alice:p%40ss@pg.example.com:6543/market' });
    expect(config.default).toBe('pgsql');
    expect(config.connections.pgsql).toMatchObject({
      host: 'pg.example.com', port: 6543, database: 'market', username: 'alice', password: 'p@ss',
    });
  });

  it.each([
    ['mysql://user:pass@localhost:3307/shop', 'mysql', 3307, 'shop'],
    ['mariadb://user:pass@localhost:3308/shop', 'mysql', 3308, 'shop'],
    ['postgresql://user:pass@localhost:5433/shop', 'pgsql', 5433, 'shop'],
  ])('parses URL %s', (url, driver, port, database) => {
    const config = buildDatabaseConfig({ DB_URL: url });
    expect(config.default).toBe(driver);
    const connection = driver === 'mysql' ? config.connections.mysql : config.connections.pgsql;
    expect(connection).toMatchObject({ port, database, username: 'user', password: 'pass' });
  });

  it('lets explicit DB_* values override URL values', () => {
    const config = buildDatabaseConfig({
      DB_URL: 'mysql://url_user:url_pass@url-host:3307/url_db',
      DB_HOST: 'override-host', DB_PORT: '3309', DB_DATABASE: 'override_db',
      DB_USERNAME: 'override_user', DB_PASSWORD: 'override_pass', DB_SSL: 'true',
    });
    expect(config.connections.mysql).toMatchObject({
      host: 'override-host', port: 3309, database: 'override_db',
      username: 'override_user', password: 'override_pass', ssl: true,
    });
  });

  it('rejects explicit driver and URL scheme mismatches', () => {
    expect(() => buildDatabaseConfig({
      DB_CONNECTION: 'mysql', DB_URL: 'postgres://user:pass@host/db',
    })).toThrow(/does not match/);
  });

  it.each(['not-a-url', 'oracle://host/db', 'postgres://[bad-host/db'])(
    'rejects malformed or unsupported DB_URL %s without exposing it', (url) => {
      expect(() => buildDatabaseConfig({ DB_URL: url })).toThrow();
    },
  );

  it('resolves SQLite file URLs and paths from the working directory', () => {
    expect(buildDatabaseConfig({ DB_DATABASE: 'tmp/custom.db' }).connections.sqlite.database)
      .toBe(path.resolve(process.cwd(), 'tmp/custom.db'));
    expect(buildDatabaseConfig({ DB_URL: 'file:./storage/custom.db' }).connections.sqlite.database)
      .toBe(path.resolve(process.cwd(), 'storage/custom.db'));
  });

  it('prefers DB_PATH when DB_DATABASE is a network database name', () => {
    expect(buildDatabaseConfig({
      DB_CONNECTION: 'sqlite',
      DB_DATABASE: 'armarket',
      DB_PATH: '/tmp/armarket-data/armarket.db',
    }).connections.sqlite.database).toBe('/tmp/armarket-data/armarket.db');
  });

  it('supports SQLite in-memory databases', () => {
    expect(buildDatabaseConfig({ DB_DATABASE: ':memory:' }).connections.sqlite.database).toBe(':memory:');
    expect(buildDatabaseConfig({ DB_URL: 'sqlite::memory:' }).connections.sqlite.database).toBe(':memory:');
  });

  it('does not include passwords in connection descriptions', () => {
    const config = buildDatabaseConfig({ DB_CONNECTION: 'pgsql', DB_PASSWORD: 'do-not-log-this' });
    const description = describeConnection(config.connections.pgsql);
    expect(description).toContain('pgsql://postgres@127.0.0.1:5432/armarket');
    expect(description).not.toContain('do-not-log-this');
  });
  it('decodes reserved URL characters in network credentials', () => {
    const config = buildDatabaseConfig({
      DB_URL: 'postgresql://app%40team:p%40ss%3Aword@db.example.test:5544/market',
    });
    expect(config.connections.pgsql).toMatchObject({
      username: 'app@team',
      password: 'p@ss:word',
      host: 'db.example.test',
      port: 5544,
    });
  });

  it('rejects invalid network ports supplied through a URL', () => {
    expect(() => buildDatabaseConfig({
      DB_URL: 'postgres://user:pass@localhost:70000/market',
    })).toThrow(/DB_URL is not a valid URL/);
  });

  it('does not leak a malformed DB_URL when parsing fails', () => {
    const secretUrl = 'postgres://user:very-secret@[invalid';
    let message = '';
    try {
      buildDatabaseConfig({ DB_URL: secretUrl });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toBe('DB_URL is not a valid URL.');
    expect(message).not.toContain('very-secret');
  });

});
