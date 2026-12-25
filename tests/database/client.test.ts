import { beforeEach, describe, expect, it, vi } from 'vitest';
import { database } from '../../database/drizzle';
import { DatabaseError } from '../../database/errors';

const NOW = '2026-01-01T00:00:00.000Z';
const addBrand = (id: string, name = id, slug = id) =>
  database.prepare('INSERT INTO brands (id, name, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(id, name, slug, NOW, NOW);
const brandNames = async () => (await database.prepare('SELECT name FROM brands ORDER BY id').all()).map((row) => row.name);
const addExpense = (id: string, amount: number, category = 'other') =>
  database
    .prepare('INSERT INTO platform_expenses (id, category, title, amount, expense_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(id, category, id, amount, '2026-01-01', NOW, NOW);
const amountOf = async (id: string) => (await database.prepare('SELECT amount FROM platform_expenses WHERE id = ?').get(id))?.amount;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

beforeEach(async () => {
  await database.exec('DELETE FROM brands; DELETE FROM platform_expenses');
});

describe(`database client on ${database.dialect}`, () => {
  it('uses the engine that DB_CONNECTION names', async () => {
    expect(database.dialect).toBe(process.env.DB_CONNECTION || 'sqlite');
    const sql = { sqlite: 'SELECT sqlite_version() AS v', pgsql: 'SELECT version() AS v', mysql: 'SELECT @@version_comment AS v' };
    const { v } = await database.prepare(sql[database.dialect]).get();
    expect(v).toMatch({ sqlite: /^3\./, pgsql: /^PostgreSQL/, mysql: /mysql/i }[database.dialect]);
  });

  describe('queries', () => {
    it('creates, reads, updates and deletes, and counts the changes', async () => {
      expect(await addBrand('a', 'Alpha')).toEqual({ changes: 1 });
      expect(await database.prepare('SELECT name FROM brands WHERE id = ?').get('a')).toEqual({ name: 'Alpha' });
      expect(await database.prepare('UPDATE brands SET name = ? WHERE id = ?').run('Beta', 'a')).toEqual({ changes: 1 });
      expect(await database.prepare('UPDATE brands SET name = ? WHERE id = ?').run('Beta', 'a')).toEqual({ changes: 1 });
      expect(await database.prepare('UPDATE brands SET name = ? WHERE id = ?').run('x', 'missing')).toEqual({ changes: 0 });
      expect(await database.prepare('DELETE FROM brands WHERE id = ?').run('a')).toEqual({ changes: 1 });
      expect(await database.prepare('SELECT * FROM brands WHERE id = ?').get('a')).toBeUndefined();
      expect(await database.prepare('SELECT * FROM brands').all()).toEqual([]);
    });

    it('returns numbers for counts, sums and averages', async () => {
      await addExpense('a', 10.25);
      await addExpense('b', 5.5);
      const row = await database.prepare('SELECT COUNT(*) AS n, SUM(amount) AS total, AVG(amount) AS mean, MAX(amount) AS top FROM platform_expenses').get();
      expect(row).toEqual({ n: 2, total: 15.75, mean: 7.875, top: 10.25 });
    });

    it('joins, filters, groups, sorts and pages', async () => {
      for (const [id, amount, category] of [['a', 1, 'x'], ['b', 2, 'x'], ['c', 3, 'y'], ['d', 4, 'y'], ['e', 5, 'z']] as const) {
        await addExpense(id, amount, category);
        await addBrand(id);
      }
      expect(
        await database.prepare('SELECT category, SUM(amount) AS total FROM platform_expenses GROUP BY category HAVING SUM(amount) > ? ORDER BY category').all(3)
      ).toEqual([{ category: 'y', total: 7 }, { category: 'z', total: 5 }]);
      const page = database.prepare(
        'SELECT b.name, e.amount FROM brands b JOIN platform_expenses e ON e.id = b.id WHERE e.amount >= ? ORDER BY e.amount DESC LIMIT ? OFFSET ?'
      );
      expect((await page.all(2, 2, 0)).map((row) => row.name)).toEqual(['e', 'd']);
      expect((await page.all(2, 2, 2)).map((row) => row.name)).toEqual(['c', 'b']);
    });

    it('sorts and compares text the same way on every engine', async () => {
      for (const id of ['b', 'B', 'a', 'A', 'é']) await addBrand(id);
      expect((await database.prepare('SELECT id FROM brands ORDER BY id').all()).map((row) => row.id)).toEqual(['A', 'B', 'a', 'b', 'é']);
      expect(await database.prepare('SELECT id FROM brands WHERE id = ?').all('a')).toEqual([{ id: 'a' }]);
    });

    it('ignores case in LIKE and keeps escaped wildcards literal', async () => {
      await addBrand('a', 'Fifty % Off');
      await addBrand('b', 'fifty percent');
      const names = async (sql: string, term: string) => (await database.prepare(sql).all(term)).map((row) => row.name);
      expect(await names('SELECT name FROM brands WHERE name LIKE ? ORDER BY id', '%FIFTY%')).toEqual(['Fifty % Off', 'fifty percent']);
      expect(await names("SELECT name FROM brands WHERE name LIKE ? ESCAPE '\\'", '%\\%%')).toEqual(['Fifty % Off']);
    });

    it('gives two-argument MAX and MIN the same result, next to the aggregates', async () => {
      await addExpense('a', 3);
      await addExpense('b', 8);
      const row = await database
        .prepare('SELECT MAX(amount) AS top, MAX(0, MIN(SUM(amount), 10)) AS capped, MAX(0, 5 - SUM(amount)) AS floored FROM platform_expenses')
        .get();
      expect(row).toEqual({ top: 8, capped: 10, floored: 0 });
      await database.prepare('UPDATE platform_expenses SET amount = MAX(0, amount - ?) WHERE id = ?').run(5, 'a');
      expect(await amountOf('a')).toBe(0);
    });

    it('binds parameters in order around question marks inside text', async () => {
      const row = await database.prepare("SELECT name, 'why?' AS q FROM brands WHERE name = ? AND slug <> '?' AND id IN (?, ?)");
      await addBrand('a', 'what?');
      expect(await row.all('what?', 'x', 'a')).toEqual([{ name: 'what?', q: 'why?' }]);
    });

    it('keeps null values, and stores or refuses null characters without changing the text', async () => {
      expect(await database.prepare('SELECT COALESCE(?, ?) AS v').get(null, 'x')).toEqual({ v: 'x' });
      const write = addBrand('a', 'a\u0000b');
      if (database.dialect === 'pgsql') {
        await expect(write).rejects.toThrow('Query parameter 2 contains a null character');
        expect(await brandNames()).toEqual([]);
      } else {
        await write;
        expect(await database.prepare('SELECT LENGTH(slug) AS n FROM brands').get()).toEqual({ n: 1 });
        if (database.dialect === 'mysql') expect(await brandNames()).toEqual(['a\u0000b']);
      }
    });

    it('keeps Bangla, emoji, quotes and line breaks unchanged', async () => {
      const text = `বাংলা 🛒 'single' "double" \\ back\nline`;
      await addBrand('a', text);
      expect(await brandNames()).toEqual([text]);
    });

    it('treats hostile input as plain text', async () => {
      await addBrand('a');
      expect(await database.prepare('SELECT * FROM brands WHERE id = ?').all("' OR 1=1 --")).toEqual([]);
      await addBrand("x'); DROP TABLE brands; --");
      expect(await brandNames()).toHaveLength(2);
    });

    it('refuses undefined and booleans, without repeating the value', async () => {
      await expect(database.prepare('SELECT ? AS v').get(undefined)).rejects.toThrow('Query parameter 1 has unsupported type undefined.');
      await expect(database.prepare('SELECT ? AS v').get(true)).rejects.toThrow('unsupported type boolean');
    });
  });

  describe('conflicts', () => {
    it('ignores a duplicate only when asked to', async () => {
      await addBrand('a', 'First');
      const ignore = database.prepare('INSERT OR IGNORE INTO brands (id, name, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?)');
      expect(await ignore.run('a', 'Second', 'other', NOW, NOW)).toEqual({ changes: 0 });
      expect(await ignore.run('b', 'Second', 'b', NOW, NOW)).toEqual({ changes: 1 });
      expect(await brandNames()).toEqual(['First', 'Second']);
      await expect(addBrand('a')).rejects.toMatchObject({ kind: 'unique' });
    });

    it('updates the existing row in an upsert', async () => {
      const upsert = database.prepare(
        'INSERT INTO brands (id, name, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at'
      );
      expect((await upsert.run('a', 'One', 'a', NOW, NOW)).changes).toBe(1);
      expect((await upsert.run('a', 'Two', 'a', NOW, NOW)).changes).toBe(1);
      expect(await brandNames()).toEqual(['Two']);
    });

    it('never lets an upsert change a different row that shares another unique key', async () => {
      await database.prepare("INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) VALUES ('u1', 'One', 'same@example.test', 'x', 'buyer', ?, ?)").run(NOW, NOW);
      await expect(
        database
          .prepare("INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) VALUES ('u2', 'Two', 'same@example.test', 'x', 'buyer', ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name")
          .run(NOW, NOW)
      ).rejects.toBeInstanceOf(DatabaseError);
      expect(await database.prepare("SELECT id, name FROM users WHERE email = 'same@example.test'").all()).toEqual([{ id: 'u1', name: 'One' }]);
      await database.exec("DELETE FROM users WHERE id = 'u1'");
    });

    it('reports each broken rule with the same kind on every engine', async () => {
      await addBrand('a');
      await expect(addBrand('a')).rejects.toMatchObject({ name: 'DatabaseError', kind: 'unique', message: expect.stringContaining('UNIQUE constraint failed') });
      await expect(database.prepare("INSERT INTO brands (id, name, slug) VALUES ('n', NULL, 'n')").run()).rejects.toMatchObject({ kind: 'not_null' });
      await expect(
        database.prepare("INSERT INTO districts (id, country_id, name, created_at, updated_at) VALUES ('d', 'missing', 'D', ?, ?)").run(NOW, NOW)
      ).rejects.toMatchObject({ kind: 'foreign_key' });
    });
  });

  describe('transactions', () => {
    it('commits everything or nothing', async () => {
      await database.transaction(async () => {
        await addBrand('a');
        await addBrand('b');
      });
      await expect(
        database.transaction(async () => {
          await addBrand('c');
          throw new Error('stop');
        })
      ).rejects.toThrow('stop');
      expect(await brandNames()).toEqual(['a', 'b']);
    });

    it('undoes only the inner part when a nested transaction fails', async () => {
      await database.transaction(async () => {
        await addBrand('a');
        await database
          .transaction(async () => {
            await addBrand('b');
            await database.transaction(() => addBrand('c'));
            throw new Error('inner');
          })
          .catch(() => {});
        await addBrand('d');
      });
      expect(await brandNames()).toEqual(['a', 'd']);
    });

    it('undoes nested work when the outer transaction fails', async () => {
      await expect(
        database.transaction(async () => {
          await database.transaction(() => addBrand('a'));
          throw new Error('outer');
        })
      ).rejects.toThrow('outer');
      expect(await brandNames()).toEqual([]);
    });

    it('can continue after a statement that failed and was handled', async () => {
      await addBrand('a');
      await database.transaction(async () => {
        await addBrand('a').catch(() => {});
        await addBrand('b');
      });
      expect(await brandNames()).toEqual(['a', 'b']);
    });

    it('never loses an update when many read-then-write transactions run at once', async () => {
      await addExpense('counter', 0);
      await Promise.all(
        Array.from({ length: 25 }, () =>
          database.transaction(async () => {
            const before = await amountOf('counter');
            await pause(1);
            await database.prepare('UPDATE platform_expenses SET amount = ? WHERE id = ?').run(before + 1, 'counter');
          })
        )
      );
      expect(await amountOf('counter')).toBe(25);
    });

    it('hides unfinished work from other callers', async () => {
      let seen: Promise<any[]> | undefined;
      await database.transaction(async () => {
        await addBrand('a');
        seen = database.detached(() => brandNames());
        if (database.dialect !== 'sqlite') expect(await seen).toEqual([]);
        await pause(20);
        await addBrand('b');
      });
      // SQLite has one connection, so the other caller waits and then sees all of it.
      expect(await seen).toEqual(database.dialect === 'sqlite' ? ['a', 'b'] : []);
    });

    it('runs statements of one transaction together even when they start at the same time', async () => {
      await database.transaction(() => Promise.all(['a', 'b', 'c', 'd'].map((id) => addBrand(id))));
      expect(await brandNames()).toEqual(['a', 'b', 'c', 'd']);
    });

    it('runs afterCommit work once, and only after a commit', async () => {
      const done = vi.fn();
      await database.transaction(async () => {
        database.afterCommit(done);
        await database
          .transaction(async () => {
            database.afterCommit(() => done('inner'));
            throw new Error('inner');
          })
          .catch(() => {});
        expect(done).not.toHaveBeenCalled();
      });
      expect(done.mock.calls).toEqual([[]]);
      await database
        .transaction(async () => {
          database.afterCommit(() => done('rolled back'));
          throw new Error('stop');
        })
        .catch(() => {});
      expect(done).toHaveBeenCalledTimes(1);
    });

    it('reports success when only work after the commit fails', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      await database.transaction(async () => {
        await addBrand('a');
        database.afterCommit(() => {
          throw new Error('late');
        });
      });
      expect(log).toHaveBeenCalled();
      log.mockRestore();
      expect(await brandNames()).toEqual(['a']);
    });

    it('works normally again after a failed transaction', async () => {
      for (let i = 0; i < 30; i++) await database.transaction(() => Promise.reject(new Error('x'))).catch(() => {});
      await addBrand('a');
      expect(database.isTransaction).toBe(false);
      expect(await brandNames()).toEqual(['a']);
    });

    it('refuses hand-written transaction statements', async () => {
      for (const sql of ['BEGIN', 'BEGIN IMMEDIATE', 'COMMIT', 'ROLLBACK']) {
        await expect(database.exec(sql)).rejects.toThrow('Use transaction()');
      }
    });
  });
});
