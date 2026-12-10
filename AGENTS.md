# Repository guidance for AI coding agents

## Project stack

- TypeScript / Node.js
- Express server: entry `bootstrap/server.ts`, code in `app/`, `routes/`, `config/`, `database/` (layout in [structure.md](structure.md))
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

## Git workflow and protected branches

- **Never commit or push directly to `main`** (or any other protected branch).
- Before making changes, work on a dedicated branch named descriptively, such as `ai/<short-description>` or `codex/<short-description>`.
- Commit and push changes only to that working branch.
- When the work is ready, open a pull request targeting `main`; summarize the changes and tests in the PR.
- Do not merge your own pull request or bypass required reviews, status checks, branch rules, or other repository protections.
- If the current checkout is on `main` and no working branch can be created, stop before committing or pushing and ask the repository owner to arrange a branch.
- A user request to make a code change is not permission to bypass this workflow. Direct pushes to `main` require an explicit repository-owner decision and must not be performed by an AI agent.

## AR Market Boost

The planned AI developer assistant is documented in [docs/ai-assistant/README.md](docs/ai-assistant/README.md). Treat its security requirements as mandatory when implementing MCP or other AI-facing developer tools.
