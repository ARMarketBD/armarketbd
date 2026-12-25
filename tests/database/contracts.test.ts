import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { and, asc, count, desc, eq, gt, gte, inArray, isNull, like, lte, not, or, sum } from 'drizzle-orm';

type Runtime = { db: any; accounts: any; transfers: any; close: () => Promise<void> };

async function connect(): Promise<Runtime> {
  const loadDriver = (specifier: string) => import(specifier);
  const driver = process.env.DB_CONNECTION ?? 'sqlite';

  if (driver === 'sqlite') {
    const [{ createClient }, { drizzle }, core] = await Promise.all([
      import('@libsql/client'),
      import('drizzle-orm/libsql'),
      import('drizzle-orm/sqlite-core'),
    ]);
    const client = createClient({ url: process.env.DB_URL ?? 'file:/tmp/armarket-contract.db' });
    await client.execute('PRAGMA foreign_keys = ON');
    const accounts = core.sqliteTable('contract_accounts', {
      id: core.integer('id').primaryKey({ autoIncrement: true }),
      email: core.text('email').notNull().unique(),
      balance: core.integer('balance').notNull(),
      status: core.text('status'),
    });
    const transfers = core.sqliteTable('contract_transfers', {
      id: core.integer('id').primaryKey({ autoIncrement: true }),
      fromAccount: core.integer('from_account').notNull().references(() => accounts.id),
      toAccount: core.integer('to_account').notNull().references(() => accounts.id),
      amount: core.integer('amount').notNull(),
    });
    await client.execute('DROP TABLE IF EXISTS contract_transfers');
    await client.execute('DROP TABLE IF EXISTS contract_accounts');
    await client.execute('CREATE TABLE contract_accounts (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, balance INTEGER NOT NULL CHECK (balance >= 0), status TEXT NULL)');
    await client.execute('CREATE TABLE contract_transfers (id INTEGER PRIMARY KEY AUTOINCREMENT, from_account INTEGER NOT NULL REFERENCES contract_accounts(id), to_account INTEGER NOT NULL REFERENCES contract_accounts(id), amount INTEGER NOT NULL CHECK (amount > 0))');
    return { db: drizzle(client, { schema: { accounts, transfers } }), accounts, transfers, close: async () => client.close() };
  }

  if (driver === 'pgsql') {
    const [{ Pool }, { drizzle }, core] = await Promise.all([
      loadDriver('pg'),
      import('drizzle-orm/node-postgres'),
      import('drizzle-orm/pg-core'),
    ]);
    const pool = new Pool({
      connectionString: process.env.DB_URL ?? 'postgres://armarket:armarket_test@127.0.0.1:5432/armarket',
    });
    const accounts = core.pgTable('contract_accounts', {
      id: core.serial('id').primaryKey(),
      email: core.varchar('email', { length: 255 }).notNull().unique(),
      balance: core.integer('balance').notNull(),
      status: core.varchar('status', { length: 40 }),
    });
    const transfers = core.pgTable('contract_transfers', {
      id: core.serial('id').primaryKey(),
      fromAccount: core.integer('from_account').notNull().references(() => accounts.id),
      toAccount: core.integer('to_account').notNull().references(() => accounts.id),
      amount: core.integer('amount').notNull(),
    });
    await pool.query('DROP TABLE IF EXISTS contract_transfers');
    await pool.query('DROP TABLE IF EXISTS contract_accounts');
    await pool.query('CREATE TABLE contract_accounts (id SERIAL PRIMARY KEY, email VARCHAR(255) NOT NULL UNIQUE, balance INTEGER NOT NULL CHECK (balance >= 0), status VARCHAR(40) NULL)');
    await pool.query('CREATE TABLE contract_transfers (id SERIAL PRIMARY KEY, from_account INTEGER NOT NULL REFERENCES contract_accounts(id), to_account INTEGER NOT NULL REFERENCES contract_accounts(id), amount INTEGER NOT NULL CHECK (amount > 0))');
    return { db: drizzle(pool, { schema: { accounts, transfers }, mode: 'default' }), accounts, transfers, close: async () => { await pool.end(); } };
  }

  if (driver === 'mysql') {
    const [{ createPool }, { drizzle }, core] = await Promise.all([
      loadDriver('mysql2/promise'),
      import('drizzle-orm/mysql2'),
      import('drizzle-orm/mysql-core'),
    ]);
    const pool = createPool({
      host: process.env.DB_HOST ?? '127.0.0.1',
      port: Number(process.env.DB_PORT ?? 3306),
      user: process.env.DB_USERNAME ?? 'armarket',
      password: process.env.DB_PASSWORD ?? 'armarket_test',
      database: process.env.DB_DATABASE ?? 'armarket',
      connectionLimit: 5,
      // The CI MySQL container uses caching_sha2_password without TLS.
      // This is restricted to the disposable local test server; production
      // connection security is configured by the application DatabaseManager.
      allowPublicKeyRetrieval: true,
      ssl: { rejectUnauthorized: false },
    });
    const accounts = core.mysqlTable('contract_accounts', {
      id: core.int('id').autoincrement().primaryKey(),
      email: core.varchar('email', { length: 255 }).notNull().unique(),
      balance: core.int('balance').notNull(),
      status: core.varchar('status', { length: 40 }),
    });
    const transfers = core.mysqlTable('contract_transfers', {
      id: core.int('id').autoincrement().primaryKey(),
      fromAccount: core.int('from_account').notNull().references(() => accounts.id),
      toAccount: core.int('to_account').notNull().references(() => accounts.id),
      amount: core.int('amount').notNull(),
    });
    await pool.query('DROP TABLE IF EXISTS contract_transfers');
    await pool.query('DROP TABLE IF EXISTS contract_accounts');
    await pool.query('CREATE TABLE contract_accounts (id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, email VARCHAR(255) NOT NULL UNIQUE, balance INT NOT NULL CHECK (balance >= 0), status VARCHAR(40) NULL) ENGINE=InnoDB');
    await pool.query('CREATE TABLE contract_transfers (id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, from_account INT NOT NULL, to_account INT NOT NULL, amount INT NOT NULL CHECK (amount > 0), CONSTRAINT contract_from_fk FOREIGN KEY (from_account) REFERENCES contract_accounts(id), CONSTRAINT contract_to_fk FOREIGN KEY (to_account) REFERENCES contract_accounts(id)) ENGINE=InnoDB');
    return { db: drizzle(pool, { schema: { accounts, transfers }, mode: 'default' }), accounts, transfers, close: async () => { await pool.end(); } };
  }

  throw new Error(`Unsupported DB_CONNECTION for contract tests: ${driver}`);
}

describe(`Drizzle database contract: ${process.env.DB_CONNECTION ?? 'sqlite'}`, () => {
  let runtime: Runtime;
  let db: any;
  let accounts: any;
  let transfers: any;

  beforeAll(async () => {
    runtime = await connect();
    ({ db, accounts, transfers } = runtime);
  });

  beforeEach(async () => {
    await db.delete(transfers);
    await db.delete(accounts);
    await db.insert(accounts).values([
      { email: 'sender@example.test', balance: 1000, status: 'active' },
      { email: 'receiver@example.test', balance: 100, status: null },
      { email: 'third@example.test', balance: 50, status: 'pending' },
    ]);
  });

  afterAll(async () => {
    if (runtime) await runtime.close();
  });

  it('selects records with equality, comparison, null and ordered filters', async () => {
    const rows = await db.select().from(accounts)
      .where(and(gt(accounts.balance, 75), isNull(accounts.status)))
      .orderBy(asc(accounts.email));
    expect(rows).toHaveLength(1);
    expect(rows[0].email).toBe('receiver@example.test');
  });

  it('supports compound predicates and LIKE matching', async () => {
    const rows = await db.select({ email: accounts.email }).from(accounts)
      .where(and(gt(accounts.balance, 40), like(accounts.email, '%@example.test')))
      .orderBy(desc(accounts.balance));
    expect(rows.map((row: any) => row.email)).toEqual([
      'sender@example.test', 'receiver@example.test', 'third@example.test',
    ]);
  });

  it('supports IN, NOT, and portable pagination', async () => {
    const rows = await db.select({ email: accounts.email, balance: accounts.balance })
      .from(accounts)
      .where(and(inArray(accounts.status, ['active', 'pending']), not(eq(accounts.balance, 50))))
      .orderBy(asc(accounts.balance))
      .limit(1)
      .offset(0);
    expect(rows).toEqual([{ email: 'sender@example.test', balance: 1000 }]);
  });

  it('supports inclusive numeric ranges and OR predicates', async () => {
    const rows = await db.select({ email: accounts.email, balance: accounts.balance })
      .from(accounts)
      .where(and(
        gte(accounts.balance, 50),
        lte(accounts.balance, 1000),
        or(
          eq(accounts.email, 'sender@example.test'),
          eq(accounts.email, 'third@example.test'),
        ),
      ))
      .orderBy(asc(accounts.balance));
    expect(rows).toEqual([
      { email: 'third@example.test', balance: 50 },
      { email: 'sender@example.test', balance: 1000 },
    ]);
  });

  it('groups rows and returns portable aggregate counts', async () => {
    const rows = await db.select({
      status: accounts.status,
      total: count(),
    }).from(accounts).groupBy(accounts.status);
    expect(rows.reduce((total: number, row: any) => total + Number(row.total), 0)).toBe(3);
    expect(rows.map((row: any) => row.status ?? '~').sort()).toEqual(['active', 'pending', '~']);
  });

  it('inserts, updates and reads back a record', async () => {
    await db.insert(accounts).values({ email: 'new@example.test', balance: 75, status: 'active' });
    await db.update(accounts).set({ balance: 125 }).where(eq(accounts.email, 'new@example.test'));
    const [row] = await db.select().from(accounts).where(eq(accounts.email, 'new@example.test'));
    expect(row.balance).toBe(125);
  });

  it('joins related tables and preserves relational values', async () => {
    const [sender, receiver] = await db.select().from(accounts).orderBy(asc(accounts.id));
    await db.insert(transfers).values({
      fromAccount: sender.id, toAccount: receiver.id, amount: 250,
    });
    const rows = await db.select({
      senderEmail: accounts.email,
      amount: transfers.amount,
    }).from(transfers).innerJoin(accounts, eq(transfers.fromAccount, accounts.id));
    expect(rows).toEqual([{ senderEmail: 'sender@example.test', amount: 250 }]);
  });

  it('aggregates rows using COUNT and SUM', async () => {
    const [result] = await db.select({
      total: count(),
      balance: sum(accounts.balance),
    }).from(accounts);
    expect(Number(result.total)).toBe(3);
    expect(Number(result.balance)).toBe(1150);
  });

  it('deletes only the requested record and reports the remaining rows', async () => {
    await db.delete(accounts).where(eq(accounts.email, 'third@example.test'));
    const [result] = await db.select({ total: count() }).from(accounts);
    expect(Number(result.total)).toBe(2);
  });

  it('parameterizes hostile user input', async () => {
    const hostile = "' OR 1=1 --";
    const rows = await db.select().from(accounts).where(eq(accounts.email, hostile));
    expect(rows).toEqual([]);
  });

  it('enforces unique and check constraints', async () => {
    await expect(db.insert(accounts).values({
      email: 'sender@example.test', balance: 1, status: 'active',
    })).rejects.toThrow();
    await expect(db.update(accounts).set({ balance: -1 })
      .where(eq(accounts.email, 'sender@example.test'))).rejects.toThrow();
  });

  it('enforces foreign-key constraints', async () => {
    await expect(db.insert(transfers).values({
      fromAccount: 999999, toAccount: 999998, amount: 10,
    })).rejects.toThrow();
  });

  it('commits successful transactions atomically', async () => {
    await db.transaction(async (tx: any) => {
      await tx.update(accounts).set({ balance: 750 })
        .where(eq(accounts.email, 'sender@example.test'));
      await tx.update(accounts).set({ balance: 350 })
        .where(eq(accounts.email, 'receiver@example.test'));
    });
    const rows = await db.select({ email: accounts.email, balance: accounts.balance })
      .from(accounts).orderBy(asc(accounts.email));
    expect(rows.find((row: any) => row.email === 'sender@example.test')?.balance).toBe(750);
    expect(rows.find((row: any) => row.email === 'receiver@example.test')?.balance).toBe(350);
  });

  it('rolls back a failed transaction without partial writes', async () => {
    await expect(db.transaction(async (tx: any) => {
      await tx.update(accounts).set({ balance: 500 })
        .where(eq(accounts.email, 'sender@example.test'));
      throw new Error('contract rollback sentinel');
    })).rejects.toThrow('contract rollback sentinel');
    const [sender] = await db.select({ balance: accounts.balance }).from(accounts)
      .where(eq(accounts.email, 'sender@example.test'));
    expect(sender.balance).toBe(1000);
  });
});
