# Design

## Development

The following is the proposed application structure. It separates business logic, infrastructure adapters, HTTP delivery, configuration, and operational resources so that components remain testable and replaceable.

```txt
/
├── bootstrap/            # Application bootstrap/startup files
├── app/                  # Business logic and application code
│   ├── Contracts/        # Interfaces for core components and adapters
│   ├── Providers/        # Identity/user provider implementations
│   ├── Drivers/          # Swappable guard, hash, session, token, notification drivers
│   ├── Repositories/     # Persistence implementations behind contracts
│   ├── Models/           # ORM models and document schemas
│   ├── Services/         # Coordinators: AuthManager, SessionManager, TokenManager, NotifyService
│   ├── Guards/           # Cookie and Bearer guard implementations
│   ├── Policies/         # RBAC and ownership evaluators
│   ├── Extensions/       # Extension registration, validation, lifecycle hooks
│   ├── Actions/          # Individual use-case operations
│   ├── Http/
│   │   ├── Controllers/  # Handle HTTP requests and return responses
│   │   └── Middleware/   # Authentication, authorization, and request filtering
│   └── Support/          # Shared helpers and utilities
├── config/               # Configuration
├── database/
│   ├── seeders/          # Seed data
│   ├── factories/        # Test/fake data factories
│   └── migrations/       # Schema/data migrations
├── routes/               # Application routes
├── public/               # Publicly accessible files
├── storage/              # Logs, cache, and generated files
├── tests/                # Tests
├── scripts/              # Utility scripts outside application
├── docker/               # Docker-related files
└── compose.yml           # Docker Compose
```

### Where things live (TypeScript mapping)

| Folder | Contents |
| --- | --- |
| `bootstrap/server.ts` | Express app entry point (`bun run dev` / `start`) |
| `app/Services/` | Domain services (`*Service.ts`) |
| `app/Repositories/db.ts` | JSON + SQLite backed data access layer |
| `app/Models/schema.ts` | Drizzle table schema |
| `app/Http/Middleware/` | Express middleware |
| `app/Support/` | Shared helpers (pagination, product media) |
| `config/` | `app.ts` (env/app settings), `filesystems.ts` (FlyDrive disks), `paths.ts` (runtime storage paths) |
| `database/drizzle.ts` | SQLite connection, initialization, row parsers |
| `database/seeders/` | Seed data; `database/migrations/` is the drizzle-kit output |
| `routes/` | Express routers (`*Routes.ts`) |
| `docs/integrations.md` | Setup, sandbox tests and troubleshooting for SMS, courier and calling |
| `tests/sandbox` | Local stand-ins for the Paperfly and MiMSMS APIs |
| `src/` | React + Vite frontend (unchanged location) |
| `src/components/ui/`, `src/lib/utils.ts` | shadcn/ui components (`bunx shadcn@latest add <name>`) and the `cn()` helper; config in `components.json` |
| `tests/server`, `tests/frontend`, `tests/e2e` | Vitest server tests, Vitest UI tests, Playwright specs |
| `storage/data` | SQLite database and JSON snapshots |
| `storage/uploads` | Public uploads, served at the `/uploads` URL prefix |
| `storage/private` | Private files (KYC, temp staging); never served, git-ignored |

Empty folders hold a `.gitkeep` until code is added to them.
