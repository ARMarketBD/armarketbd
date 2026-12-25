# Multi-database runtime implementation

This checklist tracks the implementation work after the database architecture decision. It is separate from the architecture proposal: an item is complete only after its code and tests are present.

## Required architecture

- [ ] Keep Drizzle ORM as the only application query API.
- [ ] Support SQLite, PostgreSQL, and MySQL through their Drizzle dialects and maintained drivers.
- [ ] Provide one asynchronous, typed application-facing database API.
- [ ] Centralize connection creation, configuration, pooling, transactions, health checks, and graceful shutdown.
- [ ] Keep dialect-specific schema builders and migrations isolated.
- [ ] Keep native driver connections out of repositories and services.

## Implementation sequence

- [ ] Inventory all direct SQLite imports, synchronous statements, SQLite-only SQL, and schema dependencies.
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
- [ ] No production code path depends on synchronous node:sqlite.
- [ ] The same repository contract tests pass on SQLite, PostgreSQL, and MySQL.
- [ ] Existing SQLite data and behavior are preserved.
- [ ] Fresh installations can be provisioned from migrations and explicit seeders.
- [ ] Type-check, application tests, database matrix, and Docker smoke tests pass.

Do not mark this work complete based on connection tests alone. The repository layer, migrations, and application call sites must all work on each supported database.
