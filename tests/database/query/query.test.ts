import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

describe('SQLite query and transaction behaviour', () => {
  let database: DatabaseSync;

  beforeEach(() => {
    database = new DatabaseSync(':memory:');
    database.exec('PRAGMA foreign_keys = ON');
    database.exec(`
      CREATE TABLE accounts (
        id INTEGER PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        balance INTEGER NOT NULL CHECK (balance >= 0)
      );
      CREATE TABLE transfers (
        id INTEGER PRIMARY KEY,
        from_account INTEGER NOT NULL REFERENCES accounts(id),
        to_account INTEGER NOT NULL REFERENCES accounts(id),
        amount INTEGER NOT NULL CHECK (amount > 0)
      );
    `);
    database.prepare('INSERT INTO accounts (email, balance) VALUES (?, ?)')
      .run('sender@example.test', 1000);
    database.prepare('INSERT INTO accounts (email, balance) VALUES (?, ?)')
      .run('receiver@example.test', 100);
  });

  afterEach(() => database.close());

  it('supports parameterized select, insert, update and delete queries', () => {
    const insert = database.prepare('INSERT INTO accounts (email, balance) VALUES (?, ?)');
    const result = insert.run('third@example.test', 50);
    expect(Number(result.lastInsertRowid)).toBe(3);

    const selected = database.prepare('SELECT email, balance FROM accounts WHERE id = ?').get(3);
    expect(selected).toEqual({ email: 'third@example.test', balance: 50 });

    database.prepare('UPDATE accounts SET balance = ? WHERE id = ?').run(75, 3);
    expect(database.prepare('SELECT balance FROM accounts WHERE id = ?').get(3))
      .toEqual({ balance: 75 });

    const deleted = database.prepare('DELETE FROM accounts WHERE id = ?').run(3);
    expect(Number(deleted.changes)).toBe(1);
    expect(database.prepare('SELECT id FROM accounts WHERE id = ?').get(3)).toBeUndefined();
  });

  it('supports named parameters and all-row queries', () => {
    const rows = database.prepare('SELECT id, email FROM accounts WHERE balance >= $minimum ORDER BY id')
      .all({ $minimum: 100 });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ email: 'sender@example.test' });
  });

  it('returns a single row and a stable empty result for missing records', () => {
    expect(database.prepare('SELECT * FROM accounts WHERE id = ?').get(1))
      .toMatchObject({ email: 'sender@example.test' });
    expect(database.prepare('SELECT * FROM accounts WHERE id = ?').get(404)).toBeUndefined();
    expect(database.prepare('SELECT * FROM accounts WHERE id = ?').all(404)).toEqual([]);
  });

  it('keeps user input parameterized rather than executing injected SQL', () => {
    const hostileInput = "' OR 1=1 --";
    const rows = database.prepare('SELECT * FROM accounts WHERE email = ?').all(hostileInput);
    expect(rows).toEqual([]);
    expect(database.prepare('SELECT COUNT(*) AS count FROM accounts').get())
      .toEqual({ count: 2 });
  });

  it('enforces unique and check constraints', () => {
    expect(() => database.prepare('INSERT INTO accounts (email, balance) VALUES (?, ?)')
      .run('sender@example.test', 20)).toThrow(/UNIQUE constraint failed/);
    expect(() => database.prepare('UPDATE accounts SET balance = ? WHERE id = ?').run(-1, 1))
      .toThrow(/CHECK constraint failed/);
  });

  it('enforces foreign-key constraints', () => {
    expect(() => database.prepare(
      'INSERT INTO transfers (from_account, to_account, amount) VALUES (?, ?, ?)',
    ).run(1, 999, 10)).toThrow(/FOREIGN KEY constraint failed/);
  });

  it('commits successful transactions atomically', () => {
    database.exec('BEGIN');
    database.prepare('UPDATE accounts SET balance = balance - ? WHERE id = ?').run(250, 1);
    database.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?').run(250, 2);
    database.exec('COMMIT');

    expect(database.prepare('SELECT balance FROM accounts WHERE id = 1').get())
      .toEqual({ balance: 750 });
    expect(database.prepare('SELECT balance FROM accounts WHERE id = 2').get())
      .toEqual({ balance: 350 });
  });

  it('rolls back failed transactions without partial writes', () => {
    database.exec('BEGIN');
    database.prepare('UPDATE accounts SET balance = balance - ? WHERE id = ?').run(250, 1);
    expect(() => database.prepare('UPDATE accounts SET balance = ? WHERE id = ?').run(-1, 2))
      .toThrow(/CHECK constraint failed/);
    database.exec('ROLLBACK');

    expect(database.prepare('SELECT balance FROM accounts WHERE id = 1').get())
      .toEqual({ balance: 1000 });
    expect(database.prepare('SELECT balance FROM accounts WHERE id = 2').get())
      .toEqual({ balance: 100 });
  });

  it('returns affected-row counts for writes', () => {
    const result = database.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?')
      .run(25, 1);
    expect(Number(result.changes)).toBe(1);
  });
});
