# Database architecture

## Decision

Use **Knex.js** as the database foundation for SQLite, PostgreSQL, and MySQL.

Knex is selected because it provides one consistent query-builder and schema-builder API across all three required database engines, along with transactions, connection pooling, migrations, and seed support. It is a closer fit for the Laravel-style developer experience requested by this project than maintaining separate Drizzle schema definitions for each dialect.

Use the official Knex dialect clients:

- SQLite: `better-sqlite3`
- PostgreSQL: `pg`
- MySQL: `mysql2`

All application database access will be asynchronous, including SQLite. Do not expose native driver connections to application services or repositories.

## Goals

- Keep the existing SQLite database as the default for local development.
- Support PostgreSQL and MySQL through the same application-facing API.
- Centralize connection configuration, lifecycle, pooling, transactions, and health checks.
- Use versioned, repeatable migrations and explicit seeders.
- Keep SQL dialect differences inside migrations or narrowly scoped database adapters.
- Preserve existing application behavior and data while migrating the implementation.
- Test the same repository contract against all three engines.

## Target structure

```text
config/
  database.ts

database/
  DatabaseManager.ts
  ConnectionFactory.ts
  contracts/
    DatabaseConnection.ts
  connections/
    SQLiteConnection.ts
    PostgreSQLConnection.ts
    MySQLConnection.ts
  migrations/
  seeders/
  factories/
  testing/

app/
  Models/
  Repositories/
  Services/
```

The exact filenames may be adjusted to match the repository's existing naming conventions. Avoid creating wrapper classes that only forward every Knex method; abstractions must own real application policy such as connection selection, lifecycle, transactions, or health checks.

## Application-facing API

The application should depend on a small central database manager rather than importing a driver or a global SQLite instance.

Expected usage:

```ts
import { DB } from '@/database';

const user = await DB.table('users')
  .where({ id: userId })
  .first();

await DB.transaction(async (trx) => {
  await trx('orders').insert(order);
  await trx('order_items').insert(items);
});
```

The public API should provide:

- `DB.connection(name?)` for the configured/default connection.
- `DB.table(name)` for the shared query builder.
- `DB.transaction(callback)` for atomic work.
- `DB.schema` for migration and schema tooling, not ad-hoc runtime DDL.
- `DB.health()` for readiness checks.
- `DB.close()` for graceful shutdown and test cleanup.

Connection creation should be lazy and centralized. Pool defaults must be appropriate per driver; SQLite must use a single connection for a file-backed database. Credentials must never be logged.

## Models and repositories

Keep domain types and model responsibilities in `app/Models`. Keep persistence queries in repositories. Services must not import Knex or native database drivers directly.

Repositories will be migrated to async methods. Preserve their current business-facing return shapes where possible so route and service changes remain focused. Do not introduce a second ORM or an Active Record layer merely to imitate Laravel; Knex plus typed models and repositories is the simpler maintainable boundary for this application.

## Schema and migrations

Use Knex's schema builder for portable table definitions and its migration runner for ordered schema changes. Migrations are the source of truth for new installations.

The first migration must safely adopt existing SQLite installations: it must create missing structures without deleting or recreating existing tables or data. Existing SQLite schema and data need to be reconciled before any migration is marked as applied.

Use dialect-specific migrations only where a feature cannot be represented portably. Keep those differences isolated and tested. Seeders must be explicit, idempotent where appropriate, and must never insert production demo credentials by default.

## Migration strategy

1. Add the Knex database foundation and contract tests without changing production startup.
2. Add driver configuration and connection lifecycle tests for SQLite, PostgreSQL, and MySQL.
3. Introduce the migration baseline and verify it against a copy of the existing SQLite database.
4. Convert repository methods to async in bounded groups, preserving behavior and adding regression tests.
5. Replace SQLite-only SQL constructs with portable query-builder operations or isolated dialect adapters.
6. Convert startup, seeders, health checks, and shutdown to the database manager.
7. Run the full test suite against all three database services in CI and build the Docker image.
8. Only after all checks pass, update deployment configuration. Do not change the live Render service as part of this branch.

## Non-goals

- Do not require an external database service for local development.
- Do not silently switch an existing deployment to another database.
- Do not remove the existing SQLite database or data during migration.
- Do not claim multi-database support while any production code path still directly depends on SQLite.
- Do not change unrelated application features or deploy to production from this branch.

## Completion criteria

- No application repository or service imports `node:sqlite`, `better-sqlite3`, `pg`, or `mysql2` directly.
- All repository operations use the same async application-facing API.
- Existing SQLite data survives the migration and application upgrade.
- Fresh databases can be created using migrations and seeders.
- Repository contract tests pass on SQLite, PostgreSQL, and MySQL.
- Type-check, unit/server/database tests, and Docker build pass in CI.
- Runtime configuration selects the intended driver and fails clearly on invalid configuration.
