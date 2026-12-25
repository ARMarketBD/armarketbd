# Multi-database runtime implementation

**Status:** the app runs on SQLite, PostgreSQL and MySQL. [database.md](database.md) describes the result.

**Changed from the plan:** repositories do not use Drizzle's query builder. They keep their SQL, awaited, behind one
client (`database/client.ts`) that translates a small common subset per engine. Rewriting several hundred tested
statements would have been a second large risk in the same change. Drizzle provides the schemas, the migrations and
`drizzleDb`. The items that asked for the query builder stay open.

This checklist tracks the implementation work after the database architecture decision. An item is complete only after its code and tests are present.

## Required architecture

- [ ] Keep Drizzle ORM as the only application query API.
- [x] Support SQLite, PostgreSQL, and MySQL through their Drizzle dialects and maintained drivers.
- [x] Provide one asynchronous, typed application-facing database API.
- [x] Centralize connection creation, configuration, pooling, transactions, health checks, and graceful shutdown.
- [x] Keep dialect-specific schema builders and migrations isolated.
- [x] Keep native driver connections out of repositories and services.

## Baseline audit (completed)

This describes the code before the change. The PR branch was audited after the schema and CI groundwork:

- `app/Models/schema.ts`: 65 `sqliteTable()` declarations; the file imports `drizzle-orm/sqlite-core`.
- `database/drizzle.ts`: opens `node:sqlite` using `DatabaseSync`, configures SQLite PRAGMAs, and runs SQLite-specific integrity/recovery SQL.
- `app/Repositories/db.ts`: 5,643 lines; 55 direct `sqlite.prepare()` calls and 15 direct `sqlite.exec()` calls remain.
- `database/drizzle.ts`: 2,400 lines; it still opens `node:sqlite` through `DatabaseSync` and contains 32 direct `sqlite.prepare()` calls and 77 direct `sqlite.exec()` calls. The repository imports the SQLite connection and helper functions directly; it does not currently use `drizzleDb` for its query operations.
- `schema.ts`, `schema.pg.ts`, and `schema.mysql.ts` each contain 65 table declarations, and the database CI workflow currently exercises schema generation/table queries and a shared Drizzle contract against all three engines. Those checks do not execute the application repository against those engines.

These findings are the migration baseline.

## Implementation sequence

- [x] Inventory the current SQLite runtime, repository call sites, schema dependencies, and CI baseline.
- [x] Add and lock the PostgreSQL and MySQL drivers; retain the existing SQLite driver.
- [x] Define aligned SQLite, PostgreSQL, and MySQL Drizzle schemas.
- [x] Establish versioned migrations for all three dialects.
- [x] Verify SQLite migration adoption against an existing database copy without data loss.
- [ ] Convert repository persistence methods to asynchronous Drizzle operations in bounded groups.
- [x] Convert all callers and preserve existing repository return contracts.
- [x] Replace SQLite-only SQL with portable Drizzle operations or narrowly scoped dialect adapters.
- [x] Move startup seeding, health checks, and shutdown to the database manager.
- [x] Add one shared repository contract suite and run it against all three engines in CI.
- [x] Verify Docker startup and deployment configuration only after all database suites pass.

## Acceptance criteria

- [x] No application repository or service directly imports a native database driver.
- [x] Only `database/sqliteEngine.ts` and `database/sqliteSchema.ts` use `node:sqlite`; everything else awaits the shared client.
- [x] The same repository contract tests pass on SQLite, PostgreSQL, and MySQL.
- [x] Existing SQLite data and behavior are preserved.
- [x] Fresh installations can be provisioned from migrations and explicit seeders.
- [x] Type-check, application tests, database matrix, and Docker smoke tests pass.


## Render production target

PostgreSQL is the production database, hosted as a PostgreSQL server process inside the existing Render Docker web-service container. Do not provision a separate Render-managed PostgreSQL service. The Node.js application connects to PostgreSQL over localhost; the Docker entrypoint/supervisor owns startup, readiness, initialization, and shutdown for both processes.

- [x] Keep the existing Render web service as the only Render service; do not add a managed PostgreSQL resource.
- [x] Add PostgreSQL server installation and a supervised startup process to the existing Docker image, with the Node.js app started only after PostgreSQL passes its readiness check.
- [x] Initialize the database and application role idempotently at container startup; keep credentials internal to the container and out of source control.
- [ ] Configure the app's default production connection internally (`DB_CONNECTION=pgsql` and a localhost connection URL); do not require manually entering database connection variables in the Render Dashboard.
- [ ] Store PostgreSQL data under a dedicated data directory and mount that directory to durable storage. Declare the disk in the repository's Render Blueprint/configuration where supported, rather than creating a separate database service.
- [ ] Verify the current Render service plan supports the required persistent disk before enabling PostgreSQL in production. The service was inspected as a Free plan service and currently has no persistent disk; its ordinary container filesystem is ephemeral. Do not claim production persistence or switch live traffic to PostgreSQL until durable storage is available.
- [x] Keep SQLite as the local default and in CI; keep MySQL as a supported selectable dialect.
- [x] Verify PostgreSQL migrations, existing-data preservation, Docker startup, health checks, restart recovery, graceful shutdown, and persistence before the production switch.

Important deployment constraint: running PostgreSQL in the same container does not make its data persistent. If the container is restarted or redeployed without a persistent disk, PostgreSQL data can be lost. A persistent disk must be provisioned for the existing web service (via a reviewed Render Blueprint change or equivalent service configuration); this is storage for the same service, not a separate Render PostgreSQL service.

Do not set production `DB_CONNECTION=pgsql` or migrate live data until durable storage has been verified on the live service. `render.yaml` stays on the Free plan with SQLite; [docker.md](docker.md) lists the steps to switch.
