import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { compileQuery } from '../../database/dialect';
import { database } from '../../database/drizzle';

const ROOT = path.resolve(__dirname, '../..');
const PREPARE_CALL = /\.prepare\(\s*(`(?:[^`\\]|\\[\s\S])*`|'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")\s*,?\s*\)/g;

function sourceFiles(folder: string): string[] {
  return fs.readdirSync(path.join(ROOT, folder), { recursive: true, encoding: 'utf-8' })
    .filter((name) => name.endsWith('.ts'))
    .map((name) => path.join(folder, name));
}

/** Statements whose text is fixed. Those built from parts are covered by the tests of each feature. */
function fixedStatements(): Array<{ where: string; sql: string }> {
  return ['app', 'routes', 'bootstrap', 'database/defaults.ts'].flatMap((entry) =>
    (entry.endsWith('.ts') ? [entry] : sourceFiles(entry)).flatMap((file) => {
      const source = fs.readFileSync(path.join(ROOT, file), 'utf-8');
      return [...source.matchAll(PREPARE_CALL)]
        .filter((match) => !match[1].includes('${'))
        .map((match) => ({
          where: `${file}:${source.slice(0, match.index).split('\n').length}`,
          sql: match[1].slice(1, -1).replace(/\\([\s\S])/g, '$1'),
        }));
    })
  );
}

/** Asks the engine to parse a statement and resolve its tables and columns, without running it. */
async function check(sql: string): Promise<void> {
  if (database.dialect === 'pgsql') {
    await database.exec(`PREPARE portability_check AS ${compileQuery(sql, 'pgsql').sql}`);
    await database.exec('DEALLOCATE portability_check');
    return;
  }
  // EXPLAIN hides the start of the statement from the compiler, so remove the one rewrite that needs it.
  const statement = database.dialect === 'mysql' ? sql.replace(/^\s*INSERT OR IGNORE/i, 'INSERT') : sql;
  await database.prepare(`EXPLAIN ${statement}`).all(...parameters(sql));
}

const parameters = (sql: string) => Array.from({ length: (sql.match(/\?/g) || []).length }, () => 1);

describe(`application SQL on ${database.dialect}`, () => {
  it('compiles every fixed statement in the application', async () => {
    const statements = fixedStatements();
    expect(statements.length).toBeGreaterThan(300);
    const failures: string[] = [];
    for (const { where, sql } of statements) {
      // One connection, so PREPARE and DEALLOCATE meet, and nothing is kept.
      await database.transaction(() => check(sql)).catch((err) => failures.push(`${where} ${err.message}`));
    }
    expect(failures).toEqual([]);
  });
});
