# Repository guidance for AI coding agents

## Project stack

- TypeScript / Node.js
- Express server in `server.ts` and `server/`
- React + Vite frontend
- Drizzle ORM with SQLite/libSQL
- FlyDrive storage abstraction
- Vitest and Playwright tests

Always inspect the current implementation and installed package versions before changing code. Do not assume Laravel, PHP, Next.js, Prisma, or a different database layer.

## Change expectations

- Follow existing folder structure, naming, error-handling, and service patterns.
- Prefer existing services, database helpers, and utilities over duplicate implementations.
- Keep secrets and private data out of source code, logs, test fixtures, and AI context.
- Never expose KYC files, private seller/staff documents, credentials, tokens, or raw customer records.
- Do not run destructive database operations, migrations, deployments, or production actions without explicit approval.
- Add or update focused Vitest tests for behavior changes; use Playwright when browser behavior is affected.
- Do not silently change database schema or data formats. Explain compatibility implications and include tests.
- Keep changes scoped; do not reformat unrelated files.

## AR Market Boost

The planned AI developer assistant is documented in [docs/ai-assistant/README.md](docs/ai-assistant/README.md). Treat its security requirements as mandatory when implementing MCP or other AI-facing developer tools.
