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
