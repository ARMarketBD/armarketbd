# Database Portability

## Goal

Support SQLite, MySQL, and PostgreSQL without coupling application features to a specific database engine. SQLite remains the default so existing installations continue to work.

This is a migration plan, not a claim that all three engines are supported today.

## Current implementation

The application is currently SQLite-specific in several important places:

- `app/Models/schema.ts` defines tables with Drizzle's SQLite column builders.
- `database/drizzle.ts` opens `node:sqlite` directly, configures SQLite pragmas, performs SQLite integrity checks, and contains a large SQLite-specific schema initializer.
- `app/Repositories/db.ts` imports the SQLite connection and performs direct synchronous SQL operations.
- `drizzle.config.ts` selects the SQLite dialect and a fixed SQLite database file.
- `.env.example` documents a SQLite file URL as the database connection.

Because these paths are used by application features, adding database packages or switching the Drizzle dialect alone would not provide working MySQL or PostgreSQL support.

## Target configuration

Use one explicit connection setting:

| Variable | Purpose |
| --- | --- |
| `DB_CONNECTION` | `sqlite`, `mysql`, or `postgresql` |
| `DATABASE_URL` | Connection URL for the selected driver |
| `DB_POOL_MIN` | Optional minimum pool size where supported |
| `DB_POOL_MAX` | Optional maximum pool size where supported |

SQLite remains the default when no connection is specified. Existing SQLite deployments must continue to use their current database file unless the operator explicitly changes configuration.

Example URLs:

- SQLite: `file:./storage/data/sqlite.db`
- MySQL: `mysql://user:password@127.0.0.1:3306/armarket`
- PostgreSQL: `postgresql://user:password@127.0.0.1:5432/armarket`

Credentials must be provided through environment variables or a secret manager, never committed to the repository.

## Target architecture

Keep database-specific concerns at the infrastructure boundary:

- **Configuration** validates the selected driver and connection settings at startup.
- **Database providers** create and close the native Drizzle connection for the selected engine.
- **Schema definitions** provide equivalent table definitions for each Drizzle dialect while preserving the same logical model and constraints.
- **Repositories** expose application-level operations and must not import native driver clients.
- **Migrations** are maintained and tested per dialect.
- **Transactions** are explicit repository/service operations and must not depend on synchronous SQLite APIs.

Do not introduce a generic SQL abstraction that hides useful Drizzle capabilities or silently translates vendor-specific SQL. Prefer typed Drizzle queries and small, explicit dialect-specific implementations where behavior genuinely differs.

## Migration phases

### Phase 1 — Inventory and contracts

- Identify every direct SQLite import and SQL operation.
- Define the database configuration contract and connection lifecycle.
- Identify SQLite-only SQL, pragmas, data types, and startup behavior.
- Preserve the current SQLite runtime as the compatibility baseline.

### Phase 2 — Connection and schema layer

- Add MySQL and PostgreSQL drivers supported by the installed Drizzle version.
- Introduce dialect-specific schema definitions with equivalent logical fields, indexes, and constraints.
- Select the correct schema and driver from validated configuration.
- Keep SQLite as the default and retain existing database files.

### Phase 3 — Repository migration

- Replace synchronous `DatabaseSync` calls with asynchronous, typed repository operations.
- Move raw SQL out of feature code and centralize unavoidable dialect-specific queries.
- Preserve transaction boundaries and atomic updates.
- Keep current JSON serialization, boolean handling, timestamps, and numeric behavior consistent across engines.

### Phase 4 — Migrations and data safety

- Maintain separate migration histories for SQLite, MySQL, and PostgreSQL.
- Add explicit migration and status commands.
- Never delete or recreate a database automatically after a failed integrity check.
- Require backups and an explicit operator action for destructive recovery or data conversion.
- Document supported upgrade paths from existing SQLite installations.

### Phase 5 — Verification and documentation

- Run repository and integration tests against all three database engines.
- Verify constraints, indexes, transactions, pagination, sorting, and concurrent writes.
- Add CI services for MySQL and PostgreSQL while retaining SQLite tests.
- Document setup, environment variables, migrations, backups, and limitations for each engine.

## Acceptance criteria

- [ ] SQLite remains the default and existing SQLite data is preserved.
- [ ] MySQL can initialize its schema and pass the server test suite.
- [ ] PostgreSQL can initialize its schema and pass the server test suite.
- [ ] The same application-level repository contract works with all three engines.
- [ ] No feature repository imports `node:sqlite` or a native database client.
- [ ] Migrations are repeatable and tested for each supported dialect.
- [ ] Database startup failures never trigger automatic deletion of user data.
- [ ] CI runs the relevant test suite against all supported engines.

## Compatibility policy

A database engine is considered supported only after its schema, migrations, repository operations, and integration tests pass. Installing a driver or accepting a connection URL alone does not count as support.
