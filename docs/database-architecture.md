# Database architecture

> This was the plan. The implementation differs in one point: repositories use one awaited SQL client instead of
> Drizzle's query builder. See [database.md](database.md) for how it works now.

## Decision

Use **Drizzle ORM** as the single application query API for SQLite, PostgreSQL, and MySQL.

The application must use Drizzle's dialect-specific drivers and schema builders while keeping repository and service code on the same Drizzle query API. Do not introduce Knex, a second query builder, or a custom ORM. Driver-specific details belong in the database connection factory, schema definitions, migrations, and narrowly scoped SQL adapters.

Use the maintained Drizzle drivers:

- SQLite: the already-installed `@libsql/client` with Drizzle's libSQL adapter (local `file:` URL for local/staging use)
- PostgreSQL: `pg`
- MySQL: `mysql2`

All application database access will be asynchronous, including SQLite, so the same repository contract works with the asynchronous PostgreSQL and MySQL drivers. Do not expose native driver connections to application services or repositories.

## Goals

- Keep the existing SQLite database as the default for local development.
- Support PostgreSQL and MySQL through the same Drizzle query API.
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
  schemas/
    sqlite.ts
    postgres.ts
    mysql.ts
  migrations/
    sqlite/
    postgres/
    mysql/
  seeders/
  testing/

app/
  Models/
  Repositories/
  Services/
```

The exact filenames may be adjusted to match the repository's existing naming conventions. Avoid wrapper classes that merely forward Drizzle methods; abstractions must own real application policy such as connection selection, lifecycle, transactions, or health checks.

## Application-facing API

Repositories and services should import the configured Drizzle instance from one database module and use the same Drizzle query API regardless of the selected dialect.

Expected usage:

```ts
import { db } from '@/database';

const user = await db.query.usersTable.findFirst({
  where: (users, { eq }) => eq(users.email, email),
});

await db.insert(schema.orders).values(order);
await db.transaction(async (tx) => {
  await tx.insert(schema.orders).values(order);
  await tx.insert(schema.orderItems).values(items);
});
```

The public database module should provide:

- The configured Drizzle instance with typed schema.
- A centralized connection lifecycle and graceful `close()`.
- A health/readiness check.
- Transaction support through Drizzle.
- Migration and schema tooling that is separate from application startup.

Connection creation should be lazy or explicitly initialized once at bootstrap. Pool defaults must be appropriate per driver; SQLite must use a single connection for a file-backed database. Credentials must never be logged.

## Models, schemas, and repositories

Keep domain types and model responsibilities in `app/Models`. Keep persistence queries in repositories. Services must not import native database drivers directly.

Drizzle schemas are dialect-specific: SQLite's `sqliteTable`, PostgreSQL's `pgTable`, and MySQL's `mysqlTable` are not interchangeable. Define corresponding typed schemas for each dialect and keep their table/column names and application-level row contracts aligned. Do not pretend one SQLite schema can be passed unchanged to PostgreSQL or MySQL.

Repositories will be migrated to async methods. Preserve their current business-facing return shapes where possible so route and service changes remain focused. Keep Drizzle as the only query API; isolate unavoidable dialect differences in database-specific helpers rather than adding a parallel ORM.

## Schema and migrations

Use Drizzle Kit migrations for each dialect, with explicit configuration and output directories. Migrations are the source of truth for new installations.

The first migration must safely adopt existing SQLite installations: it must create missing structures without deleting or recreating existing tables or data. Existing SQLite schema and data need to be reconciled before any migration is marked as applied.

Keep dialect-specific migration differences isolated and tested. Seeders must be explicit, idempotent where appropriate, and must never insert production demo credentials by default.

## Migration strategy

1. Add the Drizzle database foundation and contract tests without changing production startup.
2. Add the three official driver dependencies and connection lifecycle tests for SQLite, PostgreSQL, and MySQL.
3. Create aligned dialect-specific Drizzle schemas and migration baselines; verify SQLite adoption against a copy of the existing database.
4. Convert repository methods to async in bounded groups, preserving behavior and adding regression tests.
5. Replace SQLite-only SQL constructs with portable Drizzle operations or isolated dialect adapters.
6. Convert startup, seeders, health checks, and shutdown to the database manager.
7. Run the same database/repository contract suite against SQLite, PostgreSQL, and MySQL service containers in CI and build the Docker image.
8. Only after all checks pass, update deployment configuration. Do not change the live Render service as part of this branch.

## Non-goals

- Do not require an external database service for local development.
- Do not silently switch an existing deployment to another database.
- Do not remove the existing SQLite database or data during migration.
- Do not claim multi-database support while any production code path still directly depends on SQLite.
- Do not change unrelated application features or deploy to production from this branch.

## Completion criteria

- Application repositories use Drizzle's query API and do not import native database drivers.
- SQLite, PostgreSQL, and MySQL have aligned typed schemas and tested migrations.
- All repository operations use the same asynchronous application-facing Drizzle API.
- Existing SQLite data survives the migration and application upgrade.
- Fresh databases can be created using migrations and seeders.
- Repository contract tests pass on SQLite, PostgreSQL, and MySQL.
- Type-check, unit/server/database tests, and Docker build pass in CI.
- Runtime configuration selects the intended driver and fails clearly on invalid configuration.
