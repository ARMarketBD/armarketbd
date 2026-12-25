# Database configuration

The active database is chosen in `.env`, Laravel-style. Configuration lives in `config/database.ts`
and is resolved by `database/connection.ts` (no side effects, safe to import anywhere).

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

## Status

| Driver | Config | Runtime | Migrations |
| ------ | ------ | ------- | ---------- |
| sqlite | yes | yes | not via drizzle-kit yet (schema is created by `initializeDatabase()`) |
| mysql | yes | not yet | not yet |
| pgsql | yes | not yet | not yet |

Setting `DB_CONNECTION=mysql` or `pgsql` today fails at startup with a clear message instead of
silently using SQLite.

## Roadmap to full MySQL/PostgreSQL support

1. **(this change)** Config and connection resolution; SQLite behaviour unchanged.
2. **Async repository layer.** `app/Repositories/db.ts` is still synchronous because it directly uses `node:sqlite`; its current audit finds 55 `sqlite.prepare()` and 15 `sqlite.exec()` calls. `database/drizzle.ts` adds another 32 `sqlite.prepare()` and 77 `sqlite.exec()` calls. Convert repository operations and every caller to an asynchronous typed Drizzle API; do not hide these calls behind a generic SQL-string adapter.
3. **Dialect-aware schema and migrations.** Move table creation from the hand-written
   `initializeDatabase()` script to Drizzle migrations; add `pgTable` / `mysqlTable` schemas generated
   from one source of truth.
4. **Dialect-specific SQL.** Replace `INSERT OR IGNORE` / `INSERT OR REPLACE` / `GLOB` / `COLLATE NOCASE` /
   `PRAGMA` / `sqlite_master` usage with portable Drizzle calls or per-dialect helpers.
5. **CI.** Run the full application/repository contract suite against SQLite, PostgreSQL and MySQL service containers. Existing CI currently verifies schema generation, application-table queries, and isolated Drizzle contracts; it does not yet prove application repository runtime compatibility.
