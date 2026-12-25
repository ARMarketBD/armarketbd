import { describe, expect, it } from 'vitest';
import { compileQuery, splitStatements } from '../../database/dialect';

const pg = (sql: string, keys = {}) => compileQuery(sql, 'pgsql', keys).sql;
const mysql = (sql: string) => compileQuery(sql, 'mysql');

describe('SQL compiler', () => {
  it('leaves SQLite statements alone', () => {
    const sql = "INSERT OR IGNORE INTO t (a) VALUES (?) -- note";
    expect(compileQuery(sql, 'sqlite').sql).toBe(sql);
  });

  it('numbers PostgreSQL placeholders but not question marks inside text', () => {
    expect(pg("SELECT * FROM t WHERE a = ? AND b = 'why?' AND c = ?")).toBe("SELECT * FROM t WHERE a = $1 AND b = 'why?' AND c = $2");
  });

  it('translates duplicate handling', () => {
    expect(pg('INSERT OR IGNORE INTO t (a) VALUES (?)')).toBe('INSERT INTO t (a) VALUES ($1) ON CONFLICT DO NOTHING');
    expect(mysql('INSERT OR IGNORE INTO t (a) VALUES (?)')).toMatchObject({ sql: 'INSERT INTO t (a) VALUES (?)', ignoreDuplicates: true });
    expect(mysql('INSERT INTO t (a) VALUES (?) ON CONFLICT(a) DO NOTHING').ignoreDuplicates).toBe(true);
  });

  it('translates INSERT OR REPLACE with the primary key of the table', () => {
    expect(pg('INSERT OR REPLACE INTO t (id, a) VALUES (?, ?)', { t: ['id'] })).toContain('ON CONFLICT (id) DO UPDATE SET a = excluded.a');
    expect(() => pg('INSERT OR REPLACE INTO t (id, a) VALUES (?, ?)')).toThrow('known primary key');
    expect(mysql('INSERT OR REPLACE INTO t (id) VALUES (?)').sql).toMatch(/^REPLACE INTO/);
  });

  it('protects MySQL upserts from changing a row that clashed on another key', () => {
    expect(mysql('INSERT INTO t (id, a) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET a = excluded.a').sql).toContain(
      'ON DUPLICATE KEY UPDATE id = IF(id = VALUES(id), id, NULL), a = VALUES(a)'
    );
  });

  it('turns two-argument MAX and MIN into GREATEST and LEAST, also when nested', () => {
    expect(pg('SELECT MAX(0, MIN(a, b)), MAX(c) FROM t')).toBe('SELECT GREATEST(0, LEAST(a, b)), MAX(c) FROM t');
  });

  it('keeps the case of mixed-case names on PostgreSQL', () => {
    expect(pg('SELECT COUNT(*) AS postCount FROM t')).toContain('AS "postCount"');
  });

  it('doubles backslashes in MySQL text', () => {
    expect(mysql("SELECT * FROM t WHERE a LIKE ? ESCAPE '\\'").sql).toContain("ESCAPE '\\\\'");
  });

  it('splits scripts at semicolons outside text', () => {
    expect(splitStatements("DELETE FROM a; INSERT INTO b VALUES ('x;y'); ")).toEqual(['DELETE FROM a', "INSERT INTO b VALUES ('x;y')"]);
  });
});
