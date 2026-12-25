import { describeConnection, type ConnectionConfig } from '../config/database';

export type DatabaseErrorKind = 'unique' | 'foreign_key' | 'check' | 'not_null' | 'connection' | 'other';

const MESSAGES: Partial<Record<DatabaseErrorKind, string>> = {
  unique: 'UNIQUE constraint failed',
  foreign_key: 'FOREIGN KEY constraint failed',
  check: 'CHECK constraint failed',
  not_null: 'NOT NULL constraint failed',
};

/** One error shape for all engines, so callers never look at driver-specific codes. */
export class DatabaseError extends Error {
  readonly kind: DatabaseErrorKind;
  readonly code?: string;

  constructor(kind: DatabaseErrorKind, message: string, options: { code?: string; cause?: unknown } = {}) {
    super(message, { cause: options.cause });
    this.name = 'DatabaseError';
    this.kind = kind;
    this.code = options.code;
  }
}

const POSTGRES_KINDS: Record<string, DatabaseErrorKind> = {
  '23505': 'unique',
  '23503': 'foreign_key',
  '23514': 'check',
  '23502': 'not_null',
};

const MYSQL_KINDS: Record<string, DatabaseErrorKind> = {
  ER_DUP_ENTRY: 'unique',
  ER_DUP_ENTRY_WITH_KEY_NAME: 'unique',
  ER_NO_REFERENCED_ROW: 'foreign_key',
  ER_NO_REFERENCED_ROW_2: 'foreign_key',
  ER_ROW_IS_REFERENCED: 'foreign_key',
  ER_ROW_IS_REFERENCED_2: 'foreign_key',
  ER_CHECK_CONSTRAINT_VIOLATED: 'check',
  ER_BAD_NULL_ERROR: 'not_null',
  ER_NO_DEFAULT_FOR_FIELD: 'not_null',
};

const CONNECTION_CODES = new Set([
  'ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT', 'EPIPE', 'EHOSTUNREACH',
  'PROTOCOL_CONNECTION_LOST', 'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR', 'ER_SERVER_SHUTDOWN', 'ER_CON_COUNT_ERROR',
  '57P01', '57P02', '57P03', '53300', '08000', '08001', '08003', '08004', '08006',
]);

function classify(err: any): DatabaseErrorKind {
  const code = String(err?.code ?? '');
  const message = String(err?.message ?? '');
  if (POSTGRES_KINDS[code]) return POSTGRES_KINDS[code];
  if (MYSQL_KINDS[code]) return MYSQL_KINDS[code];
  if (CONNECTION_CODES.has(code)) return 'connection';
  if (/Connection terminated|Client has encountered a connection error|connection timeout|Pool is closed|Can't add new command when connection is in closed state/i.test(message)) return 'connection';
  if (/UNIQUE constraint failed/.test(message)) return 'unique';
  if (/FOREIGN KEY constraint failed/.test(message)) return 'foreign_key';
  if (/CHECK constraint failed/.test(message)) return 'check';
  if (/NOT NULL constraint failed/.test(message)) return 'not_null';
  if (/file is not a database|database is (closed|not open)|disk I\/O error/.test(message)) return 'connection';
  return 'other';
}

export function toDatabaseError(err: unknown): DatabaseError {
  if (err instanceof DatabaseError) return err;
  const source = err as any;
  const kind = classify(source);
  const detail = String(source?.message || source?.code || err);
  const prefix = MESSAGES[kind];
  return new DatabaseError(kind, prefix && !detail.includes(prefix) ? `${prefix}: ${detail}` : detail, {
    code: source?.code ? String(source.code) : undefined,
    cause: err,
  });
}

/** The connection can die after COMMIT was sent and before the answer, so the result is not known. */
export function commitFailure(err: unknown): DatabaseError {
  const error = toDatabaseError(err);
  if (error.kind !== 'connection') return error;
  return new DatabaseError('connection', `The connection was lost during COMMIT, so the change may or may not be saved: ${error.message}`, {
    code: 'COMMIT_UNKNOWN',
    cause: err,
  });
}

export const isUniqueViolation = (err: unknown): boolean => toDatabaseError(err).kind === 'unique';

const HINTS: Record<string, string> = {
  ECONNREFUSED: 'Nothing is listening there. Check that the server is running, and DB_HOST and DB_PORT.',
  ENOTFOUND: 'The host name does not resolve. Check DB_HOST.',
  ETIMEDOUT: 'The server did not answer. Check DB_HOST, DB_PORT and firewall rules.',
  '28P01': 'The login was refused. Check DB_USERNAME and DB_PASSWORD.',
  '28000': 'The login was refused. Check DB_USERNAME, DB_PASSWORD and DB_SSL.',
  ER_ACCESS_DENIED_ERROR: 'The login was refused. Check DB_USERNAME and DB_PASSWORD.',
  PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED: 'This MySQL login needs an encrypted connection. Set DB_SSL=true, and DB_SSL_VERIFY=false if the server uses a self-signed certificate.',
  '3D000': 'The database does not exist. Create it, or check DB_DATABASE.',
  ER_BAD_DB_ERROR: 'The database does not exist. Create it, or check DB_DATABASE.',
  ER_DBACCESS_DENIED_ERROR: 'This user may not use that database. Check DB_DATABASE and its grants.',
};

/** Startup error that says what to fix. It never contains the password. */
export function connectionFailure(connection: ConnectionConfig, err: unknown): DatabaseError {
  const code = String((err as any)?.code ?? '');
  const hint = HINTS[code] ?? toDatabaseError(err).message;
  return new DatabaseError('connection', `Cannot connect to ${describeConnection(connection)}${code ? ` (${code})` : ''}. ${hint}`, {
    code: code || undefined,
    cause: err,
  });
}
