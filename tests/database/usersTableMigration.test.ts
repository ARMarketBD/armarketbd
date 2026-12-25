import { describe, expect, it } from 'vitest';
import { initializeDatabase, database } from '../../database/drizzle';

const userColumns = async () => (await database.prepare("PRAGMA table_info('users')").all()).map((c: any) => c.name).sort();

async function addRestrictedUser(id: string) {
  const values: Record<string, string | number> = {
    id,
    name: 'Restricted',
    email: `${id}@example.test`,
    password_hash: 'test-only-hash',
    role: 'admin',
    is_banned: 1,
    ban_reason: 'fraud',
    is_suspended: 1,
    feed_restricted: 1,
    role_id: 'role_test',
    individual_permissions_revoke: '["orders.view"]',
    session_version: 7,
    account_active: 0,
    created_at: '2026-01-01',
    updated_at: '2026-01-01',
  };
  const cols = Object.keys(values);
  await database
    .prepare(`INSERT INTO users (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`)
    .run(...Object.values(values));
  return values;
}

const readUser = async (id: string) => await database.prepare('SELECT * FROM users WHERE id = ?').get(id);

describe('users table migration', () => {
  it('keeps bans, suspensions, staff roles and session versions after a restart', async () => {
    await initializeDatabase();
    const user = await addRestrictedUser('usr_restart');
    await initializeDatabase();
    await initializeDatabase();
    expect(await readUser('usr_restart')).toMatchObject(user);
  });

  // Older SQLite files are upgraded in place. PostgreSQL and MySQL use database/migrations.
  it.runIf(database.dialect === 'sqlite')('upgrades an old table with unique emails without losing any data', async () => {
    await initializeDatabase();
    const { sql } = await database.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'").get() as any;
    const oldSql = sql.replace(/UNIQUE\s*\(\s*email\s*,\s*role\s*\)/i, 'UNIQUE(email)');
    expect(oldSql).not.toBe(sql);
    await database.exec(`PRAGMA foreign_keys = OFF; DROP TABLE users; ${oldSql}; PRAGMA foreign_keys = ON;`);
    const columns = await userColumns();
    const user = await addRestrictedUser('usr_upgrade');

    await initializeDatabase();

    expect(await readUser('usr_upgrade')).toMatchObject(user);
    expect(await userColumns()).toEqual(columns);
    // The same email can now be used for a second role.
    await database
      .prepare("INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) VALUES (?, 'B', ?, 'x', 'buyer', '', '')")
      .run('usr_upgrade_buyer', user.email);
    expect(await readUser('usr_upgrade_buyer')).toBeDefined();
  });
});
