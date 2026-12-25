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

The current `main` baseline was inspected before changing runtime behavior:

- `app/Models/schema.ts`: 65 `sqliteTable()` declarations; the file imports `drizzle-orm/sqlite-core`.
- `database/drizzle.ts`: opens `node:sqlite` using `DatabaseSync`, configures SQLite PRAGMAs, and runs SQLite-specific integrity/recovery SQL.
- `app/Repositories/db.ts`: 5,643 lines; 37 direct `sqlite.prepare()` calls, 15 direct `sqlite.exec()` calls, and 78 synchronous method declarations matching the repository-method audit.
- The repository imports the SQLite connection and helper functions directly; it does not currently use `drizzleDb` for its query operations.
- `database/connection.ts` correctly rejects MySQL/PostgreSQL at runtime today. This guard must remain until their schemas, repositories, and migrations are actually usable.
- CI currently runs one SQLite-only job and installs with `bun install --frozen-lockfile`.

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

PostgreSQL is the intended production database on Render; SQLite remains supported for local development and the SQLite CI contract. The application remains a Docker web service. The production connection must be supplied through Render environment variables (prefer a private/internal PostgreSQL connection URL), never committed credentials.

- [ ] Finish and verify PostgreSQL support across schemas, migrations, repositories, transactions, startup, health checks, and shutdown.
- [ ] Provision/attach the Render PostgreSQL database and configure the app's `DB_CONNECTION=pgsql` and private `DB_URL` only after the PostgreSQL runtime tests pass.
- [ ] Keep SQLite as the local default and keep SQLite in the CI database matrix.
- [ ] Verify Render deployment health and persistence using PostgreSQL before changing the production service away from SQLite.

Do not set Render's production `DB_CONNECTION` to `pgsql` yet: the current runtime intentionally rejects it until the repository and schema migration is complete. Changing the environment variable before then would prevent the application from starting.
