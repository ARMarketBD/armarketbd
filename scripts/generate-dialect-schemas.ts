import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

/**
 * app/Models/schema.ts (SQLite) is the one schema people edit. This writes the PostgreSQL and
 * MySQL versions from it, so the three can never drift apart:
 *
 *   bun run db:schema
 *
 * Then create the versioned migrations with `bun run db:generate`.
 */
const MODELS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../app/Models');
const HEADER = '// Generated from schema.ts by scripts/generate-dialect-schemas.ts. Do not edit by hand.\n';
/** MySQL can index at most 3072 bytes, which is three utf8mb4 columns of this length. */
const KEY_LENGTH = 255;
/** Single-column unique keys that hold longer values. */
const LONG_KEYS: Record<string, number> = { public_url: 700 };

const IMPORT = /^import \{([^}]*)\} from 'drizzle-orm\/sqlite-core';$/m;

export function toPostgresSchema(source: string): string {
  const body = source
    .replace(IMPORT, "import { check, doublePrecision, index, integer, pgTable, primaryKey, text, uniqueIndex } from 'drizzle-orm/pg-core';")
    .replace(/\bsqliteTable\(/g, 'pgTable(')
    // SQLite REAL is 8 bytes; PostgreSQL "real" is only 4 and would round money.
    .replace(/: real\(/g, ': doublePrecision(');
  return HEADER + body;
}

export function toMysqlSchema(source: string): string {
  const tables = source.split(/(?=^export const )/m);
  const converted = tables.map((table) => {
    // MySQL cannot index or reference an unbounded text column.
    const keyed = new Set<string>();
    for (const match of table.matchAll(/^ {2}(\w+): text\('\w+'\)[^\n]*(?:primaryKey|unique|references)\(/gm)) keyed.add(match[1]);
    for (const match of table.matchAll(/^ {2}(?:primaryKey|index|uniqueIndex)\(.*$/gm)) {
      for (const column of match[0].matchAll(/table\.(\w+)/g)) keyed.add(column[1]);
      for (const column of (/\.where\(sql`(.*)`\)/.exec(match[0])?.[1] ?? '').matchAll(/[a-z_]+/g)) keyed.add(column[0]);
    }
    return table
      .replace(/^( {2})(\w+): text\('(\w+)'\)(.*)$/gm, (_line, indent, key, name, rest) =>
        keyed.has(key)
          ? `${indent}${key}: varchar('${name}', { length: ${LONG_KEYS[name] ?? KEY_LENGTH} })${rest}`
          : // TEXT stops at 64 KB, but these columns hold JSON lists.
            `${indent}${key}: longtext('${name}')${rest}`
      )
      // Long text only takes a default written as an expression. The value may be on its own line.
      .replace(/(longtext\('\w+'\)(?:\s*\.\w+\(\))*)\s*\.default\(\s*('(?:[^'\\]|\\.)*')\s*\)/g, '$1.default(sql`($2)`)')
      .replace(/: integer\(/g, ': int(')
      .replace(/: real\(/g, ': double(')
      // MySQL has no partial indexes. A NULL key part never conflicts, so it does the same job.
      .replace(/\.on\((table\.(\w+))([^`\n]*)\)\.where\(sql`([^`\n]*)`\)/g, (_all, _ref, column, rest, condition) =>
        `.on(sql\`(CASE WHEN ${condition} THEN ${column} END)\`${rest})`
      )
      .replace(/sql`(LOWER|UPPER)\((.*?)\)`/g, 'sql`($1($2))`');
  });
  const body = converted
    .join('')
    .replace(IMPORT, "import { check, double, index, int, longtext, mysqlTable, primaryKey, uniqueIndex, varchar } from 'drizzle-orm/mysql-core';")
    .replace(/\bsqliteTable\(/g, 'mysqlTable(');
  return HEADER + body;
}

export function generateDialectSchemas(): Record<'schema.pg.ts' | 'schema.mysql.ts', string> {
  const source = fs.readFileSync(path.join(MODELS_DIR, 'schema.ts'), 'utf-8');
  return { 'schema.pg.ts': toPostgresSchema(source), 'schema.mysql.ts': toMysqlSchema(source) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const [file, content] of Object.entries(generateDialectSchemas())) {
    fs.writeFileSync(path.join(MODELS_DIR, file), content);
    console.log(`Wrote app/Models/${file}`);
  }
}
