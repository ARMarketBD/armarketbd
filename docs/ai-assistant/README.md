# AR Market Boost (AI Developer Assistant)

AR Market Boost is the planned, project-aware developer assistant for AR Market BD, inspired by the developer experience of Laravel Boost.

It will expose trusted application context to AI coding agents through the Model Context Protocol (MCP). It is intended for local development first; it is not a public production API.

## Project context

The current application is a TypeScript/Node.js project using:

- Express for the HTTP server and API routes
- React and Vite for the frontend
- Drizzle ORM with SQLite/libSQL
- FlyDrive for local and S3-compatible file storage
- Vitest and Playwright for tests

The assistant must inspect the actual installed versions and source code at runtime rather than assuming that this list never changes.

## Planned capabilities

1. **Project overview** — detect runtime, package manager, scripts, dependencies, framework versions, and relevant project structure.
2. **Application routes** — discover Express endpoints and their source locations.
3. **Database awareness** — inspect Drizzle schemas, migrations, SQLite table/column/index metadata, and relationships where they can be established safely.
4. **Configuration awareness** — explain configuration keys and required environment-variable names without exposing secret values.
5. **Logs and diagnostics** — inspect explicitly selected, sanitized application logs and help trace errors to source files.
6. **Version-aware documentation** — identify installed package versions and retrieve documentation relevant to those versions.
7. **Project instructions and skills** — load repository guidance and focused workflows so agents follow AR Market BD conventions.
8. **Development workflows** — explain and, in a later phase, run approved tests, type checks, and existing npm scripts.
9. **Code assistance** — use the collected context to help agents plan changes, locate implementation points, generate code, and suggest tests.

## Implementation phases

### Phase 1 — Foundation and safe read-only context

- Add the MCP server as a separate development tool, isolated from the public Express API.
- Detect project metadata, scripts, dependencies, and versions.
- Read repository instructions and a bounded project file index.
- Discover Express routes and Drizzle schema/migration files.
- Add automated tests for discovery and secret redaction.
- Keep all tools read-only.

### Phase 2 — Database, logs, and documentation

- Add read-only database schema inspection; do not expose customer or seller records by default.
- Add sanitized log inspection with path restrictions and size limits.
- Add version-aware documentation lookup for installed dependencies.
- Add structured diagnostics for common development and test failures.

### Phase 3 — Approved development actions

- Add allowlisted commands for lint/type-check/test/build workflows.
- Require explicit user/agent approval before any command that writes files, changes a database, or mutates application state.
- Never provide unrestricted shell access through MCP.
- Keep migrations, destructive database operations, deployments, and production actions disabled by default.

## Security requirements

- Bind the MCP server to local stdio for the initial implementation; do not expose an unauthenticated network listener.
- Never return values from `.env`, credentials, tokens, cookies, private keys, or secret configuration.
- Redact sensitive values from logs and command output.
- Restrict file access to the repository root and deny secret/private-storage paths.
- Do not read or return KYC documents, customer records, seller private data, or production database contents.
- Use read-only database connections and bounded results for inspection.
- Do not execute arbitrary shell commands or arbitrary SQL supplied by an AI agent.
- Make write-capable features opt-in, narrowly allowlisted, auditable, and approval-gated.

## Initial MCP tool surface (planned)

| Tool | Purpose | Initial access |
| --- | --- | --- |
| `project_overview` | Runtime, package versions, scripts, project layout | Read-only |
| `list_routes` | Express route inventory and source locations | Read-only |
| `inspect_database_schema` | Tables, columns, indexes, migrations | Read-only metadata |
| `list_project_guidance` | Find project instructions and skills | Read-only |
| `search_project` | Search source files within safe paths | Read-only |
| `read_project_file` | Read a bounded, non-sensitive project file | Read-only |
| `get_sanitized_logs` | Read bounded, redacted logs | Read-only |
| `get_package_docs` | Documentation matching installed package versions | Read-only |

This document records the intended architecture. It does not claim that the MCP server or these tools have already been implemented.
