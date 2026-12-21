import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { buildDatabaseConfig } from '../../../config/database';
import {
  IMPLEMENTED_DRIVERS,
  assertDriverImplemented,
  resolveActiveConnection,
  resolveConnection,
} from '../../../database/connection';

describe('database connection resolution', () => {
  it('marks SQLite as the only currently implemented runtime driver', () => {
    expect(IMPLEMENTED_DRIVERS).toEqual(['sqlite']);
    expect(resolveActiveConnection({}).driver).toBe('sqlite');
  });

  it.each(['mysql', 'mariadb', 'pgsql', 'postgres', 'postgresql'])(
    'fails fast for configured but unavailable driver %s',
    (driver) => {
      const connection = resolveConnection({ DB_CONNECTION: driver });
      expect(connection.driver).toBe(driver === 'mariadb' ? 'mysql' : driver === 'postgres' || driver === 'postgresql' ? 'pgsql' : driver);
      expect(() => assertDriverImplemented(connection)).toThrow(/only sqlite is supported/);
      expect(() => resolveActiveConnection({ DB_CONNECTION: driver })).toThrow(/docs\/database\.md/);
    },
  );

  it('does not open a connection while resolving configuration', () => {
    expect(() => resolveConnection({
      DB_CONNECTION: 'mysql',
      DB_HOST: '127.0.0.1',
      DB_PORT: '1',
    })).not.toThrow();
  });

  it('opens and closes an isolated SQLite in-memory connection', () => {
    const connection = buildDatabaseConfig({ DB_DATABASE: ':memory:' }).connections.sqlite;
    const database = new DatabaseSync(connection.database);
    try {
      database.exec('CREATE TABLE connection_probe (id INTEGER PRIMARY KEY, value TEXT NOT NULL)');
      database.prepare('INSERT INTO connection_probe (value) VALUES (?)').run('connected');
      expect(database.prepare('SELECT value FROM connection_probe WHERE id = ?').get(1))
        .toEqual({ value: 'connected' });
    } finally {
      database.close();
    }
  });

  it('enforces SQLite foreign keys on an explicitly configured connection', () => {
    const database = new DatabaseSync(':memory:');
    try {
      database.exec('PRAGMA foreign_keys = ON');
      database.exec('CREATE TABLE parents (id INTEGER PRIMARY KEY)');
      database.exec('CREATE TABLE children (id INTEGER PRIMARY KEY, parent_id INTEGER REFERENCES parents(id))');
      expect(() => database.prepare('INSERT INTO children (parent_id) VALUES (?)').run(999))
        .toThrow(/FOREIGN KEY constraint failed/);
    } finally {
      database.close();
    }
  });
});
