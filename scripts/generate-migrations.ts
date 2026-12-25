import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

/**
 * Writes the next versioned migration for PostgreSQL and MySQL after a schema change:
 *
 *   bun run db:schema && bun run db:generate <name>
 *
 * SQLite is upgraded by database/sqliteSchema.ts, because its installations predate migrations.
 *
 * Text must compare byte by byte, as SQLite does. Otherwise MySQL would treat "ABC" and "abc" as the
 * same id or token, and PostgreSQL would sort by the server's language. drizzle-kit cannot express
 * that, so it is added to the new files here.
 */
const name = process.argv[2];
if (!name || !/^[a-z0-9_]+$/.test(name)) {
  console.error('Usage: bun run db:generate <name_in_snake_case>');
  process.exit(1);
}

const TARGETS = [
  {
    dialect: 'postgresql',
    folder: 'pgsql',
    schema: 'schema.pg.ts',
    finish: (sql: string) => sql.replace(/^(\s*"\w+"|.* ADD COLUMN "\w+"|.* SET DATA TYPE) text\b/gm, '$1 text COLLATE "C"'),
  },
  {
    dialect: 'mysql',
    folder: 'mysql',
    schema: 'schema.mysql.ts',
    finish: (sql: string) => sql.replace(/^\);/gm, ') DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;'),
  },
];

for (const target of TARGETS) {
  const folder = path.join('database', 'migrations', target.folder);
  const existing = new Set(fs.existsSync(folder) ? fs.readdirSync(folder) : []);
  execFileSync(
    'bunx',
    ['drizzle-kit', 'generate', '--dialect', target.dialect, '--schema', `./app/Models/${target.schema}`, '--out', folder, '--name', name],
    { stdio: 'inherit' }
  );
  for (const file of fs.readdirSync(folder).filter((entry) => entry.endsWith('.sql') && !existing.has(entry))) {
    const filePath = path.join(folder, file);
    fs.writeFileSync(filePath, target.finish(fs.readFileSync(filePath, 'utf-8')));
  }
}
