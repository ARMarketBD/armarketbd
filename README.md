# AR Market BD

A multi-vendor marketplace that connects customers with retailers, wholesalers, and importers through one commerce platform.

AR Market BD brings product discovery, seller storefronts, customer accounts, order management, and marketplace operations together. It also includes community-style Market Feed features and dedicated workspaces for customers, sellers, staff, and administrators.

## Overview

Running a multi-vendor marketplace involves more than listing products. Buyers need a reliable shopping and order experience, sellers need tools to manage products and fulfilment, and platform operators need secure controls for staff, moderation, communications, and marketplace settings.

AR Market BD provides these workflows in one application. Its React frontend communicates with an Express API, while the backend coordinates authentication, marketplace services, persistence, real-time communication, and file storage.

## Core Features

- **Multi-vendor commerce** — Retail, wholesale, and importer product discovery, seller stores, product details, carts, checkout, and order tracking.
- **Role-based workspaces** — Separate customer, seller, staff, and administrator experiences, with granular staff permissions and protected administrative operations.
- **Market Feed and community** — Social-style posts, profiles, seller follows, discovery, trending content, notifications, and moderation/reporting workflows.
- **Secure accounts** — Registration and login, email/mobile OTP flows, password recovery, optional two-factor authentication, token-based sessions, and account status controls.
- **Live support and messaging** — Customer/guest chat, staff chat tools, and real-time updates over WebSockets.
- **Marketplace operations** — Seller KYC workflows, product and inventory management, analytics, seller levels, commissions/deductions, notifications, and IVR order follow-up.
- **Media and file storage** — Image processing and responsive image delivery, private document handling, and configurable local or S3-compatible storage.

## How It Works

1. **Discover and engage** — Visitors browse products, categories, brands, sellers, offers, and Market Feed content.
2. **Authenticate and transact** — Customers create accounts, manage carts, submit checkout details, and follow their orders; sellers manage their stores and fulfilment workflows.
3. **Operate and support** — Authorized staff use role-scoped dashboards to manage marketplace activity, customer support, moderation, reporting, and platform configuration. Background services process queued media, KYC, and notification work.

## Live Preview

- **Production URL:** https://armarketbd.com
- **Demo account:** Not published.
- **Password:** Not published.

> Do not commit production credentials, API keys, signing secrets, or private customer data. Use dedicated demo accounts and test credentials when sharing access.

## Architecture

The application uses a React/Vite client and an Express server. The server exposes REST endpoints and a WebSocket channel, uses Drizzle ORM with SQLite for persistence, and delegates file operations to a multi-driver storage service. Background services handle work such as image optimization, KYC processing, notifications, scheduled tasks, and IVR workflows.

```mermaid
flowchart TD
    A[React 19 Client<br/>Vite] -->|HTTP / REST| B[Express API]
    A <-->|WebSocket| C[Real-time Chat Hub]
    B --> D[Application Services]
    C --> D
    D --> E[Drizzle ORM]
    E --> F[(SQLite Database)]
    D --> G[Filesystem Service]
    G --> H[Local Storage]
    G --> I[S3 / R2 / MinIO]
    D --> J[Background Queues and Schedulers]
    J --> K[Image and KYC Workers]
    J --> L[Notification and IVR Services]
    D --> M[External Communication / AI Providers]
```

## Engineering Highlights

- **Role-scoped authorization:** Authentication, role checks, granular staff permissions, and CSRF protection are enforced in backend middleware and route groups rather than relying only on frontend visibility.
- **Resilient local persistence:** SQLite is configured with WAL mode, foreign-key enforcement, busy timeouts, integrity checks, and guarded reconnection/recovery paths.
- **Replaceable file storage:** A Laravel-style disk API is built on FlyDrive, supporting local and S3-compatible drivers, public/private visibility, signed URLs, custom driver registration, and isolated fake storage for tests.
- **Private document processing:** KYC uploads are validated and processed through background services; private KYC and staff files are not exposed through the public uploads path.
- **Real-time and asynchronous workflows:** WebSocket chat is separated from HTTP request handling, while image, KYC, and notification workloads can be processed by dedicated workers/queues.

## Performance

No reproducible load-test benchmark results are currently published for this repository. Throughput and latency figures are intentionally omitted rather than estimated.

| Concurrent Users | Throughput (req/s) | p95 Latency (ms) |
| ----------------: | -----------------: | ----------------: |
| Not measured | — | — |

> Publish benchmark results only with the test environment, hardware, dataset, workload profile, duration, and measurement tool so that results can be reproduced. Actual performance depends on deployment infrastructure and workload.

## Documentation

| Document | Description |
| -------- | ----------- |
| [Project structure](structure.md) | Proposed application structure and mapping of the current TypeScript directories. |
| [Environment example](.env.example) | Documented environment variables and configuration defaults. |
| [GitHub Issues](https://github.com/ARMarketBD/armarketbd/issues) | Feature work, bugs, and project discussions. |

Detailed API, database, deployment, and performance guides are not yet published as standalone documents.

## Tech Stack

| Layer | Technologies |
| ----- | ------------ |
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4, Radix UI, Recharts |
| Backend | Node.js, TypeScript, Express 4, WebSocket |
| Database | SQLite (`node:sqlite`), Drizzle ORM |
| Cache / Queue | Application-level queues and background workers; SQLite-backed persistence |
| File Storage | FlyDrive, local filesystem, AWS S3-compatible storage (including Cloudflare R2 and MinIO) |
| Media | Sharp, AVIF/WebP image processing |
| Testing | Vitest, Testing Library, Playwright |
| DevOps | npm scripts, GitHub Actions (where configured), environment-based configuration |

## Quick Start

### Requirements

- Node.js 22 or later.
- npm.
- A supported operating system for Node.js built-in SQLite.
- Optional: S3-compatible credentials when using cloud storage instead of the local filesystem.
- Optional: provider credentials for enabled email, SMS, AI, and IVR integrations.

### Installation

```bash
# Clone the repository
git clone https://github.com/ARMarketBD/armarketbd.git

# Navigate to the project
cd armarketbd

# Install dependencies
npm install

# Create your local environment file
cp .env.example .env

# Configure the required values in .env, then start the development server
npm run dev
```

The development server starts using `bootstrap/server.ts` (port 3000 by default). The Vite configuration provides the React frontend tooling.

### Access

- **Local:** http://localhost:3000
- **Production:** https://armarketbd.com

### Testing

```bash
# Run TypeScript checks
npm run lint

# Run unit and server tests
npm test

# Run frontend tests only
npm run test:unit

# Run server tests only
npm run test:server

# Run browser end-to-end tests (installs Playwright Chromium)
npm run test:e2e

# Build frontend assets
npm run build
```

### Create an Administrator

Use a dedicated local/test account. Set the bootstrap credentials in your environment for the one-time command; never commit them:

```bash
BOOTSTRAP_ADMIN_EMAIL=admin@example.com \
BOOTSTRAP_ADMIN_PASSWORD='use-a-unique-long-password' \
npm run admin:create
```

## Project Structure

```text
armarketbd/
├── app/
│   ├── Contracts/        # Core interfaces and contracts
│   ├── Drivers/          # Replaceable infrastructure drivers
│   ├── Guards/           # Authentication guards
│   ├── Http/             # Controllers and middleware
│   ├── Models/           # Drizzle schema and domain models
│   ├── Policies/         # Authorization policies
│   ├── Providers/        # Identity and service providers
│   ├── Repositories/     # Data access
│   ├── Services/         # Application and domain services
│   └── Support/          # Shared helpers
├── bootstrap/            # Express server entry point and startup
├── config/               # Application, path, and filesystem configuration
├── database/             # SQLite setup and Drizzle database utilities
├── docs/                 # Project documentation (when added)
├── public/               # Public static assets
├── routes/               # Express API route modules
├── scripts/              # Maintenance and admin utility scripts
├── src/                  # React application, pages, components, and utilities
├── storage/               # SQLite data, uploads, and private files
├── tests/
│   ├── frontend/          # Vitest frontend tests
│   ├── server/            # Vitest server tests
│   └── e2e/               # Playwright end-to-end tests
├── .env.example
├── package.json
├── structure.md
└── README.md
```

The backend follows a Laravel-inspired separation of services, repositories, middleware, and route modules. The frontend remains under `src/`; persistent data and uploaded files are kept under `storage/`.

## Roadmap

Planned work and current priorities are tracked in the [GitHub Issues](https://github.com/ARMarketBD/armarketbd/issues).

## Contributing

Contributions are welcome.

1. Fork the repository.
2. Create a feature branch from `main`.
3. Make focused changes and add or update tests where appropriate.
4. Run the relevant checks before submitting.
5. Open a pull request with a clear description of the change and its test results.

Please do not commit secrets, real customer data, production uploads, or local database files.

## License

No license file is currently published in this repository. Until a license is added, the project's reuse and redistribution terms are not explicitly granted.
