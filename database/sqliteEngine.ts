import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import type { EngineAdapter, QueryParameter, QueryResult, TransactionSession } from './client';
import type { CompiledQuery } from './dialect';

/** SQLite file, opened with Node's built-in driver. */
export interface SqliteEngine extends EngineAdapter {
  /** The open connection, for schema work only. */
  readonly connection: DatabaseSync;
}

export function removeSqliteFiles(targetPath: string) {
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${targetPath}${suffix}`;
    try {
      if (fs.existsSync(file)) {
        fs.unlinkSync(file);
      }
    } catch (unlinkErr) {
      console.warn(`Could not remove SQLite file ${file}:`, unlinkErr);
    }
  }
}

function configureSqlitePragmas(instance: DatabaseSync) {
  instance.exec('PRAGMA busy_timeout = 5000;');
  instance.exec('PRAGMA journal_mode = WAL;');
  instance.exec('PRAGMA synchronous = NORMAL;');
  instance.exec('PRAGMA foreign_keys = ON;');
}

function validateSqliteSchemaAndTables(instance: DatabaseSync) {
  try {
    instance.exec('PRAGMA wal_checkpoint(PASSIVE);');
  } catch {}

  const integrityRow = instance.prepare('PRAGMA integrity_check(1)').get() as
    | { integrity_check?: string }
    | undefined;
  if (integrityRow?.integrity_check !== 'ok') {
    console.warn(
      '⚠️ SQLite integrity issue detected, attempting REINDEX recovery:',
      integrityRow?.integrity_check
    );
    instance.exec('REINDEX;');
    const recheckRow = instance.prepare('PRAGMA integrity_check(1)').get() as
      | { integrity_check?: string }
      | undefined;
    if (recheckRow?.integrity_check !== 'ok') {
      throw new Error(`SQLite integrity check failed after REINDEX: ${recheckRow?.integrity_check}`);
    }
  }

  const orphanIndexes = instance
    .prepare(
      `SELECT name, tbl_name FROM sqlite_master
       WHERE type = 'index'
         AND name NOT LIKE 'sqlite_autoindex_%'
         AND NOT EXISTS (
           SELECT 1 FROM sqlite_master t WHERE t.type = 'table' AND t.name = sqlite_master.tbl_name
         )`
    )
    .all() as Array<{ name: string; tbl_name: string }>;

  if (orphanIndexes.length > 0) {
    throw new Error(
      `Detected orphan SQLite indexes without parent table: ${orphanIndexes.map((i) => `${i.name}->${i.tbl_name}`).join(', ')}`
    );
  }

  const firstTable = instance
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' LIMIT 1`)
    .get() as { name?: string } | undefined;
  if (firstTable?.name) {
    const safeName = firstTable.name.replace(/"/g, '""');
    instance.prepare(`SELECT 1 FROM "${safeName}" LIMIT 1`).get();
  } else {
    instance.prepare('SELECT count(*) AS cnt FROM sqlite_master').get();
  }
}

function openHealthySqlite(file: string): DatabaseSync {
  let instance: DatabaseSync | null = null;
  try {
    instance = new DatabaseSync(file);
    configureSqlitePragmas(instance);
    validateSqliteSchemaAndTables(instance);
    return instance;
  } catch (err: any) {
    console.warn('⚠️ Detected corrupted or malformed SQLite database, attempting recovery:', err?.message || err);
    try {
      instance?.close();
    } catch (_) {}

    // First attempt recovery by clearing stale lock/shm/wal files without destroying data
    try {
      for (const suffix of ['-shm', '-wal']) {
        const lockFile = `${file}${suffix}`;
        if (fs.existsSync(lockFile)) {
          fs.unlinkSync(lockFile);
        }
      }
      const retryInstance = new DatabaseSync(file);
      configureSqlitePragmas(retryInstance);
      validateSqliteSchemaAndTables(retryInstance);
      return retryInstance;
    } catch (_) {
      // If recovery failed, reinitialize pristine database file
      removeSqliteFiles(file);
      const fresh = new DatabaseSync(file);
      configureSqlitePragmas(fresh);
      return fresh;
    }
  }
}

const RETURNS_ROWS = /^\s*(SELECT|WITH|PRAGMA)\b|\bRETURNING\b/i;

function queryFile(connection: DatabaseSync, query: CompiledQuery, params: QueryParameter[]): QueryResult {
  const statement = connection.prepare(query.sql);
  if (RETURNS_ROWS.test(query.sql)) return { rows: statement.all(...params), changes: 0 };
  return { rows: [], changes: Number(statement.run(...params).changes) };
}

export function createSqliteEngine(file: string): SqliteEngine {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  let connection = openHealthySqlite(file);

  const isBroken = (err: any) =>
    /file is not a database|database is (closed|not open)|disk I\/O error/.test(String(err?.message ?? ''));

  return {
    dialect: 'sqlite',
    singleConnection: true,
    get connection() {
      return connection;
    },
    session: {
      async query(query, params) {
        try {
          return queryFile(connection, query, params);
        } catch (err: any) {
          if (!isBroken(err)) throw err;
          console.warn(`[SQLite] ${err.message}. Reopening the database file.`);
          try {
            connection.close();
          } catch {}
          connection = openHealthySqlite(file);
          return queryFile(connection, query, params);
        }
      },
    },
    async begin(): Promise<TransactionSession> {
      const current = connection;
      current.exec('BEGIN IMMEDIATE');
      return {
        query: async (query, params) => queryFile(current, query, params),
        async commit() {
          try {
            current.exec('COMMIT');
          } catch (err) {
            if (current.isTransaction) current.exec('ROLLBACK');
            throw err;
          }
        },
        async rollback() {
          if (current.isTransaction) current.exec('ROLLBACK');
        },
      };
    },
    async ping() {
      connection.prepare('SELECT 1').get();
    },
    async close() {
      try {
        connection.exec('PRAGMA wal_checkpoint(TRUNCATE);');
      } catch {}
      try {
        connection.close();
      } catch {}
    },
  };
}
