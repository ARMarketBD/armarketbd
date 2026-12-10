# Design

## Development

### Project structure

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

### Architecture principles

- **Separation of concerns:** Keep HTTP controllers thin. Put use-case orchestration in services and individual operations in actions.
- **Dependency inversion:** Define contracts for replaceable infrastructure and depend on those contracts from application services.
- **Replaceable drivers:** Keep guard, hashing, session, token, and notification implementations behind consistent driver interfaces.
- **Repository boundaries:** Keep persistence details behind repositories; models describe persisted entities and their relationships.
- **Explicit authorization:** Centralize role-based access control and resource ownership checks in policies. Middleware should enforce request-level boundaries.
- **Extension safety:** Validate extensions at registration, define lifecycle hooks, and keep extension permissions explicit.
- **Testability:** Test actions, services, policies, drivers, and HTTP boundaries independently. Use factories for repeatable test data.
- **Configuration:** Keep environment-specific values in configuration. Never commit credentials or secret values.
- **Operational isolation:** Keep generated files, logs, cache, scripts, and container configuration outside core business logic.

### Request lifecycle

1. The application is initialized by files in `bootstrap/`.
2. Routes map an incoming request to an HTTP controller.
3. Middleware performs request filtering and authentication/authorization checks.
4. Controllers validate and normalize input, then invoke an application action or service.
5. Actions coordinate domain work and use repositories/contracts for persistence or external integrations.
6. The controller returns the appropriate HTTP response.
7. Errors are handled consistently and diagnostic details are written to protected logs.

### Naming and implementation guidance

- Use clear, consistent class names that describe responsibilities.
- Keep interfaces in `app/Contracts/` and their infrastructure implementations in the appropriate driver or repository folders.
- Avoid putting business rules in controllers, middleware, models, or route definitions.
- Avoid generic catch-all classes and oversized manager/service classes.
- Add tests alongside each new capability and update this document when a structural decision changes.

> **Status:** This document describes the intended architecture. It is a design reference, not a claim that every directory or component already exists in the repository.
