# Database configuration

The active database is chosen in `.env`, Laravel-style. Configuration lives in `config/database.ts`
and is resolved by `database/connection.ts` (no side effects, safe to import anywhere). The app never falls
back to another engine: a wrong or unreachable database stops the startup with a message that names it.

```env
DB_CONNECTION=sqlite          # sqlite (default) | mysql | pgsql
DB_PATH=storage/data/sqlite.db  # SQLite file path

# mysql / pgsql: one URL ...
DB_URL=postgres://user:password@127.0.0.1:5432/armarket
# ... or individual values (these override parts of DB_URL)
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=armarket
DB_USERNAME=postgres
DB_PASSWORD=
DB_SSL=false
```

- `mariadb` is accepted for `mysql`; `postgres` / `postgresql` for `pgsql`.
- Without `DB_CONNECTION`, the driver is inferred from the `DB_URL` scheme; a mismatch is an error.
- Defaults: SQLite file `storage/data/sqlite.db` (same as before), MySQL port 3306, PostgreSQL port 5432.
- The legacy `DATABASE_URL` in older `.env.example` files was never read and is still ignored, so existing
  deployments keep using the same SQLite file.
- Passwords are never included in error messages or `describeConnection()` output.

Optional settings for MySQL and PostgreSQL:

| Variable | Default | Meaning |
| --- | --- | --- |
| `DB_SSL` | `false` | Use TLS |
| `DB_SSL_VERIFY` | `true` | `false` accepts a self-signed certificate |
| `DB_POOL_MAX` | `10` | Most connections open at once |
| `DB_POOL_IDLE_TIMEOUT` | `30000` | Milliseconds before an idle connection closes |
| `DB_CONNECT_TIMEOUT` | `10000` | Milliseconds to wait for a connection |
| `DB_LOCK_TIMEOUT` | `60000` | Milliseconds a transaction waits for a lock that another process holds |

## Supported engines

| Engine | Version | Tables are made by |
| --- | --- | --- |
| SQLite | the one inside Node.js | `database/sqliteSchema.ts` at startup |
| PostgreSQL | tested on 15 and 16 | `database/migrations/pgsql` at startup |
| MySQL | 8.0.17 or newer | `database/migrations/mysql` at startup |

`mariadb` is only another name for the MySQL driver. A MariaDB server is not tested, and it lacks the
`utf8mb4_0900` collations that the migrations use.

The database user must be allowed to create and change tables. On a new, empty database, starting the app
is all that is needed.

**Run one app process per database.** The repository keeps users, products and orders in memory, so a second
process would not see the changes of the first. Write locks still protect the database itself.

## How it works

- `database/drizzle.ts` opens the configured engine and exports `database`, `drizzleDb`, `activeSchema`,
  `initializeDatabase()` and `closeDatabase()`.
- `database/client.ts` is what repositories and services use. Every call is awaited:

  ```ts
  const row = await database.prepare('SELECT * FROM brands WHERE id = ?').get(id);
  await database.transaction(async () => {
    // Reads and writes here are atomic. A nested transaction() becomes a savepoint.
    database.afterCommit(() => notify());
  });
  ```

- Transactions run one at a time, as SQLite's `BEGIN IMMEDIATE` did. Keep network calls out of them.
- `database/dialect.ts` translates a small common SQL subset; its header lists what it accepts. Everything
  else must be portable. `tests/database/sqlPortability.test.ts` checks every fixed statement on the engine.
- `database/errors.ts` gives failures the same `kind` on every engine (`unique`, `foreign_key`, `connection`, ...).
- `drizzleDb` with `activeSchema` is Drizzle ORM on the active engine.

## Changing the schema

1. Edit `app/Models/schema.ts`, and `database/sqliteSchema.ts` for SQLite installations. Raise `SCHEMA_VERSION`
   there if existing rows must change.
2. Run `bun run db:schema` to regenerate `schema.pg.ts` and `schema.mysql.ts`. Do not edit those by hand.
3. Run `bun run db:generate <name>` and commit the new migration files. Never edit a released migration.

CI fails when step 2 or 3 was forgotten. Migrations hold a lock, so two processes that start together apply
them once. There are no automatic down migrations: back up before upgrading, and restore to go back. MySQL
cannot undo schema statements in a transaction, so a migration that fails half-way there needs the backup.

## Adopting an existing schema

Startup stops with "already has application tables but no migration history" when the tables were made another
way, for example with `drizzle-kit push`. Create an empty database, point `DB_URL` at it and start the app, then
copy the rows over. Do not mark migrations as applied by hand, because the column types and collations may differ.

Changing `DB_CONNECTION` does not move data. The app starts with an empty database on the new engine, and
there is no built-in copy tool from SQLite to PostgreSQL or MySQL yet.

## Differences to know about

- Text compares byte by byte on all engines (`"C"` / `utf8mb4_0900_bin`), as in SQLite. `LIKE` ignores case. In
  MySQL that includes accented letters (`É` and `é`); elsewhere only A-Z.
- PostgreSQL text cannot hold a null character, so a query with one fails there.
- `POST` routes answer an error, instead of success, when the database refuses a new account or order.

## Recovering a damaged SQLite file

The app rebuilds damaged indexes itself. For any other damage it stops, and never deletes or replaces the file.

1. Stop the app and copy the database file together with its `-wal` and `-shm` files.
2. Restore a backup, or try `sqlite3 copy.db .recover | sqlite3 recovered.db` on the copy.
3. Check the result, move the damaged files away, put the good file in place and start the app.

## Health and shutdown

- `GET /api/health` asks the database. It answers 200 with `database.driver`, or 503 when the database is down.
- `GET /api/health/live` only says that the process runs.
- Lost connections are replaced on the next query. At startup the app tries for about 10 seconds.
- `SIGTERM` stops the HTTP server and workers, waits for the open transaction and closes the pool.

## Tests

```bash
bun run test                                          # SQLite
DB_CONNECTION=pgsql DB_URL=postgres://... bun run test:server
DB_CONNECTION=mysql DB_URL=mysql://root:... bun run test:database
docker/smoke-test.sh                                  # the image with its own PostgreSQL
```

Each test file creates its own `armarket_vitest_*` database and the run drops them, so the user needs the right
to create databases. The configured database is not changed. CI runs all backend tests on all three engines.
