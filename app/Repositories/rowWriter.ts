import crypto from 'crypto';
import type { QueryParameter } from '../../database/client';
import { database } from '../../database/drizzle';
import { toDatabaseError } from '../../database/errors';

export interface StoredRow {
  id: string;
  values: QueryParameter[];
}

const ROWS_PER_STATEMENT = 100;
const VALUES_GROUP = /\bVALUES\s*(\((?:\s*\?\s*,?)+\))/i;

/**
 * Writes an in-memory collection to its table.
 *
 * The repository keeps whole collections in memory and saves them after each change. Sending every row
 * each time is cheap for a local file but not over a network, so this remembers what was last stored and
 * sends only rows that differ, many per statement.
 */
export class RowWriter {
  private readonly stored = new Map<string, string>();
  private readonly before: string;
  private readonly group: string;
  private readonly after: string;

  /** `upsert` is an INSERT of one row whose first column is `id`, with an ON CONFLICT(id) clause. */
  constructor(upsert: string) {
    const match = VALUES_GROUP.exec(upsert);
    if (!match) throw new Error('RowWriter needs one VALUES (?, ?, ...) group.');
    this.before = `${upsert.slice(0, match.index)}VALUES `;
    this.group = match[1].replace(/\s+/g, ' ');
    this.after = upsert.slice(match.index + match[0].length);
  }

  /**
   * Saves changed rows in one transaction and returns the ids that the database refused.
   * One bad row never blocks the others. Losing the connection is an error, not a refusal.
   */
  save(build: () => StoredRow[]): Promise<string[]> {
    return database.transaction(async () => {
      // Built under the write lock, so an older copy can never overwrite a newer one.
      const changed = build()
        .map((row) => ({ ...row, hash: crypto.createHash('sha1').update(JSON.stringify(row.values)).digest('base64') }))
        .filter((row) => this.stored.get(row.id) !== row.hash);
      const refused: string[] = [];

      for (let start = 0; start < changed.length; start += ROWS_PER_STATEMENT) {
        const rows = changed.slice(start, start + ROWS_PER_STATEMENT);
        try {
          await this.write(rows);
        } catch (err) {
          if (toDatabaseError(err).kind === 'connection') throw err;
          for (const row of rows) {
            try {
              await this.write([row]);
            } catch (rowErr) {
              if (toDatabaseError(rowErr).kind === 'connection') throw rowErr;
              refused.push(row.id);
              console.error(`Could not save row ${row.id}:`, (rowErr as Error).message);
            }
          }
        }
      }

      const refusedIds = new Set(refused);
      database.afterCommit(() => {
        for (const row of changed) if (!refusedIds.has(row.id)) this.stored.set(row.id, row.hash);
      });
      return refused;
    });
  }

  /** Call after deleting a row, so the same id can be stored again. */
  forget(id: string): void {
    this.stored.delete(id);
  }

  private async write(rows: StoredRow[]): Promise<void> {
    const sql = `${this.before}${rows.map(() => this.group).join(', ')}${this.after}`;
    await database.prepare(sql).run(...rows.flatMap((row) => row.values));
  }
}

/**
 * Makes repository methods atomic. They read and change the in-memory collections and then save, which
 * was one uninterrupted step while queries were synchronous. Under the write lock it still is.
 */
export function withAtomicMethods<T extends object, K extends keyof T>(target: T, names: readonly K[]): T {
  for (const name of names) {
    const method = target[name] as unknown as (...args: unknown[]) => unknown;
    (target as Record<K, unknown>)[name] = function (this: T, ...args: unknown[]) {
      return database.transaction(() => method.apply(this, args));
    };
  }
  return target;
}
