import type { DatabaseDriver } from '../config/database';

/**
 * Application queries are written once, in a small common SQL subset with `?` placeholders.
 * This file turns that text into what each engine expects. The rules are:
 *
 * - `INSERT OR IGNORE`, `ON CONFLICT (...) DO NOTHING` and `ON CONFLICT (...) DO UPDATE SET x = excluded.x`
 * - two-argument `MAX(a, b)` / `MIN(a, b)`
 * - `LIKE` ignores ASCII case and has no escape character unless `ESCAPE` is given
 * - mixed-case names keep their case
 *
 * Anything else has to be portable SQL already.
 */
export interface CompiledQuery {
  sql: string;
  /** MySQL has no per-statement "skip duplicates", so the driver treats a duplicate as zero changes. */
  ignoreDuplicates: boolean;
  /** MySQL counts an update made by an upsert as two rows. */
  isUpsert: boolean;
}

/** Primary key columns by table, needed for `INSERT OR REPLACE` on PostgreSQL. */
export type PrimaryKeys = Record<string, string[]>;

const LITERAL = /\u0001(\d+)\u0001/g;

function maskLiterals(sql: string): { text: string; literals: string[] } {
  const literals: string[] = [];
  const text = sql.replace(/'(?:[^']|'')*'|"(?:[^"]|"")*"|--[^\n]*|\/\*[\s\S]*?\*\//g, (token) => {
    if (token.startsWith('--') || token.startsWith('/*')) return ' ';
    literals.push(token);
    return `\u0001${literals.length - 1}\u0001`;
  });
  return { text, literals };
}

/** Splits `a, f(b, c), d` at its outer commas. */
function splitArguments(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') depth--;
    else if (text[i] === ',' && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

/** MAX(a, b) picks the larger value in SQLite; elsewhere MAX only aggregates. */
function rewriteScalarMinMax(text: string): string {
  const call = /\b(MAX|MIN)\s*\(/gi;
  let result = '';
  let position = 0;
  for (let match = call.exec(text); match; match = call.exec(text)) {
    const open = match.index + match[0].length;
    let depth = 1;
    let end = open;
    while (end < text.length && depth > 0) {
      if (text[end] === '(') depth++;
      else if (text[end] === ')') depth--;
      end++;
    }
    if (splitArguments(text.slice(open, end - 1)).length > 1) {
      result += text.slice(position, match.index) + (match[1].toUpperCase() === 'MAX' ? 'GREATEST(' : 'LEAST(');
      position = open;
    }
  }
  return result + text.slice(position);
}

const CONFLICT = /\bON\s+CONFLICT\s*(?:\(([^)]*)\))?\s*DO\s+(NOTHING|UPDATE\s+SET\s+([\s\S]*))\s*;?\s*$/i;
const withoutEnd = (text: string) => text.replace(/[\s;]+$/, '');

function compilePostgres(text: string, primaryKeys: PrimaryKeys): string {
  if (/^\s*INSERT\s+OR\s+IGNORE\b/i.test(text)) {
    text = `${withoutEnd(text.replace(/\bINSERT\s+OR\s+IGNORE\b/i, 'INSERT'))} ON CONFLICT DO NOTHING`;
  } else if (/^\s*INSERT\s+OR\s+REPLACE\b/i.test(text)) {
    const target = /INTO\s+(\w+)\s*\(([^)]*)\)/i.exec(text);
    const keys = target && primaryKeys[target[1]];
    if (!target || !keys) throw new Error('INSERT OR REPLACE needs a column list and a table with a known primary key.');
    const columns = target[2].split(',').map((column) => column.trim());
    const updates = columns.filter((column) => !keys.includes(column)).map((column) => `${column} = excluded.${column}`);
    text = `${withoutEnd(text.replace(/\bINSERT\s+OR\s+REPLACE\b/i, 'INSERT'))} ON CONFLICT (${keys.join(', ')}) DO UPDATE SET ${updates.join(', ')}`;
  }
  let index = 0;
  return rewriteScalarMinMax(text)
    .replace(/\bLIKE\b/gi, 'ILIKE')
    .replace(/\bILIKE\s+(\?|\u0001\d+\u0001)(?!\s*ESCAPE\b)/g, "ILIKE $1 ESCAPE ''")
    .replace(/\b[a-z_]+[A-Z]\w*\b/g, '"$&"')
    .replace(/\?/g, () => `$${++index}`);
}

function compileMysql(text: string): CompiledQuery {
  let ignoreDuplicates = false;
  let isUpsert = false;
  if (/^\s*INSERT\s+OR\s+IGNORE\b/i.test(text)) {
    // Not INSERT IGNORE: that would also hide truncated values and missing parents.
    ignoreDuplicates = true;
    text = text.replace(/\bINSERT\s+OR\s+IGNORE\b/i, 'INSERT');
  } else if (/^\s*INSERT\s+OR\s+REPLACE\b/i.test(text)) {
    isUpsert = true;
    text = text.replace(/\bINSERT\s+OR\s+REPLACE\b/i, 'REPLACE');
  }
  const conflict = CONFLICT.exec(text);
  if (conflict) {
    const before = text.slice(0, conflict.index);
    if (/^NOTHING/i.test(conflict[2])) {
      ignoreDuplicates = true;
      text = before;
    } else {
      isUpsert = true;
      // MySQL updates on a clash with any unique key. Setting the named key to NULL when it is not the
      // one that clashed raises an error, as the other engines do, instead of changing another row.
      const guards = (conflict[1] ?? '').split(',').map((column) => column.trim()).filter(Boolean)
        .map((column) => `${column} = IF(${column} = VALUES(${column}), ${column}, NULL)`);
      const updates = conflict[3].replace(/\bexcluded\.(\w+)/gi, 'VALUES($1)');
      text = `${before} ON DUPLICATE KEY UPDATE ${[...guards, updates].join(', ')}`;
    }
  }
  const sql = rewriteScalarMinMax(text).replace(
    /\bLIKE\s+(\?|\u0001\d+\u0001)(\s*ESCAPE\b)?/gi,
    (_all, pattern, escape) => `LIKE ${pattern} COLLATE utf8mb4_0900_as_ci${escape ? ' ESCAPE' : " ESCAPE ''"}`
  );
  return { sql, ignoreDuplicates, isUpsert };
}

export function compileQuery(sql: string, dialect: DatabaseDriver, primaryKeys: PrimaryKeys = {}): CompiledQuery {
  if (dialect === 'sqlite') return { sql, ignoreDuplicates: false, isUpsert: false };
  const { text, literals } = maskLiterals(sql);
  if (dialect === 'pgsql') {
    return {
      sql: compilePostgres(text, primaryKeys).replace(LITERAL, (_all, i) => literals[Number(i)]),
      ignoreDuplicates: false,
      isUpsert: false,
    };
  }
  const compiled = compileMysql(text);
  // A backslash inside quotes is an escape character in MySQL and plain text elsewhere.
  return { ...compiled, sql: compiled.sql.replace(LITERAL, (_all, i) => literals[Number(i)].replace(/\\/g, '\\\\')) };
}

/** Splits a script into statements, ignoring semicolons inside quotes. */
export function splitStatements(script: string): string[] {
  const { text, literals } = maskLiterals(script);
  return text
    .split(';')
    .map((part) => part.replace(LITERAL, (_all, i) => literals[Number(i)]).trim())
    .filter(Boolean);
}
