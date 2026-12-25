import { AsyncLocalStorage } from 'node:async_hooks';
import type { DatabaseDriver } from '../config/database';
import { compileQuery, splitStatements, type CompiledQuery } from './dialect';
import { commitFailure, toDatabaseError } from './errors';

export type QueryParameter = string | number | bigint | null | Uint8Array;

export interface RunResult {
  /** Rows inserted, updated or deleted. */
  changes: number;
}

export interface QueryResult extends RunResult {
  rows: any[];
}

/** One connection, or a pool that behaves like one. */
export interface Session {
  query(query: CompiledQuery, params: QueryParameter[]): Promise<QueryResult>;
}

/** A connection that is inside BEGIN ... COMMIT. */
export interface TransactionSession extends Session {
  commit(): Promise<void>;
  rollback(): Promise<void>;
}

/** What each engine has to provide. Everything above this line of the stack is engine-independent. */
export interface EngineAdapter {
  readonly dialect: DatabaseDriver;
  /** True when all work shares one connection, so other queries must wait for an open transaction. */
  readonly singleConnection: boolean;
  readonly session: Session;
  begin(): Promise<TransactionSession>;
  ping(): Promise<void>;
  close(): Promise<void>;
}

export interface Statement {
  get(...params: any[]): Promise<any>;
  all(...params: any[]): Promise<any[]>;
  run(...params: any[]): Promise<RunResult>;
}

class Mutex {
  private tail: Promise<void> = Promise.resolve();

  async acquire(): Promise<() => void> {
    let release!: () => void;
    const previous = this.tail;
    this.tail = new Promise((resolve) => (release = resolve));
    await previous;
    return release;
  }
}

interface TransactionScope {
  session: TransactionSession;
  active: boolean;
  savepoints: number;
  /** Statements of one transaction share a connection, so they run one after another. */
  queue: Mutex;
  afterCommit: Array<() => void>;
}

const plain = (sql: string): CompiledQuery => ({ sql, ignoreDuplicates: false, isUpsert: false });

function checkParameters(params: any[]): QueryParameter[] {
  for (const [index, value] of params.entries()) {
    const valid = value === null || ['string', 'number', 'bigint'].includes(typeof value) || value instanceof Uint8Array;
    // Names the position only: the value may be private.
    if (!valid) throw new TypeError(`Query parameter ${index + 1} has unsupported type ${typeof value}.`);
  }
  return params;
}

/**
 * The application's only way to reach a database. It has the same methods on SQLite, PostgreSQL and MySQL.
 *
 * `transaction()` runs one at a time per process and also takes a database-wide lock, which is what
 * SQLite's BEGIN IMMEDIATE always gave this code: read-then-write logic inside it cannot race.
 * Queries made anywhere below the callback join the transaction by themselves.
 */
export class DatabaseClient {
  private readonly scopes = new AsyncLocalStorage<TransactionScope>();
  private readonly writeLock = new Mutex();
  private readonly compiled = new Map<string, CompiledQuery>();

  constructor(private readonly adapter: () => EngineAdapter) {}

  get dialect(): DatabaseDriver {
    return this.adapter().dialect;
  }

  /** True when the calling code runs inside `transaction()`. */
  get isTransaction(): boolean {
    return Boolean(this.scopes.getStore()?.active);
  }

  prepare(sql: string): Statement {
    const execute = (params: any[]) => this.execute(this.compile(sql), checkParameters(params));
    return {
      get: async (...params) => (await execute(params)).rows[0],
      all: async (...params) => (await execute(params)).rows,
      run: async (...params) => ({ changes: (await execute(params)).changes }),
    };
  }

  /** Runs a script of one or more statements without parameters. */
  async exec(script: string): Promise<void> {
    for (const statement of splitStatements(script)) {
      if (/^(BEGIN|COMMIT|ROLLBACK|START\s+TRANSACTION)\b/i.test(statement)) {
        throw new Error('Use transaction() instead of BEGIN, COMMIT or ROLLBACK.');
      }
      await this.execute(this.compile(statement), []);
    }
  }

  /** Commits when `work` resolves, rolls back when it throws. A nested call becomes a savepoint. */
  async transaction<T>(work: () => T | Promise<T>): Promise<T> {
    const outer = this.scopes.getStore();
    if (outer?.active) return this.savepoint(outer, work);

    const release = await this.writeLock.acquire();
    try {
      const session = await this.adapter().begin().catch((err) => {
        throw toDatabaseError(err);
      });
      const scope: TransactionScope = { session, active: true, savepoints: 0, queue: new Mutex(), afterCommit: [] };
      try {
        const result = await this.scopes.run(scope, async () => work());
        const done = await scope.queue.acquire();
        scope.active = false;
        done();
        await session.commit().catch((err) => {
          throw commitFailure(err);
        });
        // The data is saved, so a failing callback must not make the caller think that it is not.
        for (const callback of scope.afterCommit) {
          try {
            callback();
          } catch (err) {
            console.error('[Database] Work after a commit failed:', err);
          }
        }
        return result;
      } catch (err) {
        const wasActive = scope.active;
        scope.active = false;
        // The original error matters more than a failed rollback on a connection that is already gone.
        if (wasActive) await session.rollback().catch(() => {});
        throw err;
      }
    } finally {
      release();
    }
  }

  /** Runs now, or after the current transaction has committed. Never runs if it rolls back. */
  afterCommit(callback: () => void): void {
    const scope = this.scopes.getStore();
    if (scope?.active) scope.afterCommit.push(callback);
    else callback();
  }

  /** Starts work that must not belong to the caller's transaction, such as sending an email. */
  detached<T>(work: () => T): T {
    return this.scopes.exit(work);
  }

  /** Holds back all other queries while tables change on a shared connection. */
  async withSchemaLock<T>(work: () => T | Promise<T>): Promise<T> {
    if (this.isTransaction) throw new Error('Tables cannot be changed inside a transaction.');
    const release = await this.writeLock.acquire();
    try {
      return await work();
    } finally {
      release();
    }
  }

  async ping(): Promise<void> {
    await this.adapter().ping().catch((err) => {
      throw toDatabaseError(err);
    });
  }

  private async savepoint<T>(scope: TransactionScope, work: () => T | Promise<T>): Promise<T> {
    const name = `nested_${++scope.savepoints}`;
    const pending = scope.afterCommit.length;
    await this.inScope(scope, plain(`SAVEPOINT ${name}`), []);
    try {
      const result = await work();
      await this.inScope(scope, plain(`RELEASE SAVEPOINT ${name}`), []);
      return result;
    } catch (err) {
      scope.afterCommit.length = pending;
      await this.inScope(scope, plain(`ROLLBACK TO SAVEPOINT ${name}`), []).catch(() => {});
      throw err;
    }
  }

  private compile(sql: string): CompiledQuery {
    let query = this.compiled.get(sql);
    if (!query) {
      query = compileQuery(sql, this.dialect);
      // Lists such as IN (?, ?, ?) make many variants, so the cache must not grow for ever.
      if (this.compiled.size >= 2000) this.compiled.clear();
      this.compiled.set(sql, query);
    }
    return query;
  }

  private async inScope(scope: TransactionScope, query: CompiledQuery, params: QueryParameter[]): Promise<QueryResult> {
    const release = await scope.queue.acquire();
    try {
      return await scope.session.query(query, params);
    } catch (err) {
      throw toDatabaseError(err);
    } finally {
      release();
    }
  }

  private async execute(query: CompiledQuery, params: QueryParameter[]): Promise<QueryResult> {
    const scope = this.scopes.getStore();
    if (scope?.active) return this.inScope(scope, query, params);

    const adapter = this.adapter();
    const release = adapter.singleConnection ? await this.writeLock.acquire() : undefined;
    try {
      return await adapter.session.query(query, params);
    } catch (err) {
      const error = toDatabaseError(err);
      // A pooled connection can die while idle. A read is safe to repeat once on a fresh one.
      if (error.kind === 'connection' && !adapter.singleConnection && /^\s*SELECT\b/i.test(query.sql)) {
        return await adapter.session.query(query, params).catch((again) => {
          throw toDatabaseError(again);
        });
      }
      throw error;
    } finally {
      release?.();
    }
  }
}
