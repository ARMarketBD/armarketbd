# Multi-database runtime implementation

This checklist tracks the implementation work after the database architecture decision. An item is complete only after its code and tests are present.

## Required architecture

- [ ] Keep Drizzle ORM as the only application query API.
- [ ] Support SQLite, PostgreSQL, and MySQL through their Drizzle dialects and maintained drivers.
- [ ] Provide one asynchronous, typed application-facing database API.
- [ ] Centralize connection creation, configuration, pooling, transactions, health checks, and graceful shutdown.
- [ ] Keep dialect-specific schema builders and migrations isolated.
- [ ] Keep native driver connections out of repositories and services.

## Baseline audit (completed)

The current PR branch was audited after the schema and CI groundwork:

- `app/Models/schema.ts`: 65 `sqliteTable()` declarations; the file imports `drizzle-orm/sqlite-core`.
- `database/drizzle.ts`: opens `node:sqlite` using `DatabaseSync`, configures SQLite PRAGMAs, and runs SQLite-specific integrity/recovery SQL.
- `app/Repositories/db.ts`: 5,643 lines; 55 direct `sqlite.prepare()` calls and 15 direct `sqlite.exec()` calls remain.
- `database/drizzle.ts`: 2,400 lines; it still opens `node:sqlite` through `DatabaseSync` and contains 32 direct `sqlite.prepare()` calls and 77 direct `sqlite.exec()` calls. The repository imports the SQLite connection and helper functions directly; it does not currently use `drizzleDb` for its query operations.
- `database/connection.ts` correctly rejects MySQL/PostgreSQL at runtime today. This guard must remain until their schemas, repositories, and migrations are actually usable.
- `schema.ts`, `schema.pg.ts`, and `schema.mysql.ts` each contain 65 table declarations, and the database CI workflow currently exercises schema generation/table queries and a shared Drizzle contract against all three engines. Those checks do not execute the application repository against those engines.

These findings are the migration baseline, not claims of multi-database support. The repository has not yet been converted.

## Implementation sequence

- [x] Inventory the current SQLite runtime, repository call sites, schema dependencies, and CI baseline.
- [ ] Add and lock the PostgreSQL and MySQL drivers; retain the existing SQLite driver.
- [ ] Define aligned SQLite, PostgreSQL, and MySQL Drizzle schemas.
- [ ] Establish versioned migrations for all three dialects.
- [ ] Verify SQLite migration adoption against an existing database copy without data loss.
- [ ] Convert repository persistence methods to asynchronous Drizzle operations in bounded groups.
- [ ] Convert all callers and preserve existing repository return contracts.
- [ ] Replace SQLite-only SQL with portable Drizzle operations or narrowly scoped dialect adapters.
- [ ] Move startup seeding, health checks, and shutdown to the database manager.
- [ ] Add one shared repository contract suite and run it against all three engines in CI.
- [ ] Verify Docker startup and deployment configuration only after all database suites pass.

## Acceptance criteria

- [ ] No application repository or service directly imports a native database driver.
- [ ] No production code path depends on synchronous `node:sqlite`.
- [ ] The same repository contract tests pass on SQLite, PostgreSQL, and MySQL.
- [ ] Existing SQLite data and behavior are preserved.
- [ ] Fresh installations can be provisioned from migrations and explicit seeders.
- [ ] Type-check, application tests, database matrix, and Docker smoke tests pass.

Do not mark this work complete based on connection tests alone. The repository layer, migrations, and application call sites must all work on each supported database.


## Render production target

PostgreSQL is the production database, hosted as a PostgreSQL server process inside the existing Render Docker web-service container. Do not provision a separate Render-managed PostgreSQL service. The Node.js application connects to PostgreSQL over localhost; the Docker entrypoint/supervisor owns startup, readiness, initialization, and shutdown for both processes.

- [ ] Keep the existing Render web service as the only Render service; do not add a managed PostgreSQL resource.
- [ ] Add PostgreSQL server installation and a supervised startup process to the existing Docker image, with the Node.js app started only after PostgreSQL passes its readiness check.
- [ ] Initialize the database and application role idempotently at container startup; keep credentials internal to the container and out of source control.
- [ ] Configure the app's default production connection internally (`DB_CONNECTION=pgsql` and a localhost connection URL); do not require manually entering database connection variables in the Render Dashboard.
- [ ] Store PostgreSQL data under a dedicated data directory and mount that directory to durable storage. Declare the disk in the repository's Render Blueprint/configuration where supported, rather than creating a separate database service.
- [ ] Verify the current Render service plan supports the required persistent disk before enabling PostgreSQL in production. The service was inspected as a Free plan service and currently has no persistent disk; its ordinary container filesystem is ephemeral. Do not claim production persistence or switch live traffic to PostgreSQL until durable storage is available.
- [ ] Keep SQLite as the local default and in CI; keep MySQL as a supported selectable dialect.
- [ ] Verify PostgreSQL migrations, existing-data preservation, Docker startup, health checks, restart recovery, graceful shutdown, and persistence before the production switch.

Important deployment constraint: running PostgreSQL in the same container does not make its data persistent. If the container is restarted or redeployed without a persistent disk, PostgreSQL data can be lost. A persistent disk must be provisioned for the existing web service (via a reviewed Render Blueprint change or equivalent service configuration); this is storage for the same service, not a separate Render PostgreSQL service.

Do not set production `DB_CONNECTION=pgsql` or migrate live data until the multi-dialect runtime is complete and durable storage has been verified. The current runtime intentionally rejects PostgreSQL/MySQL until the repository and schema migration is complete.
