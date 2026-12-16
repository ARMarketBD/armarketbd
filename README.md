# AR Market BD

A multi-vendor marketplace connecting customers with retailers, wholesalers, and importers.

AR Market BD brings product discovery, seller storefronts, customer accounts, order management, and marketplace operations into one platform. It combines commerce workflows with community features and role-specific workspaces for customers, sellers, staff, and administrators.

## Core Features

- **Authentication** — Registration, secure sign-in, OTP verification, and account recovery options.
- **Authorization** — Role-based access control and granular user permissions.
- **Multi-vendor Shop** — Retail, wholesale, and importer storefronts with checkout and order tracking tools.
- **Shop Market Feed** — Product discovery, seller updates, and community interaction features.
- **Support & Operations** — Chat, KYC, inventory, analytics, and team notification tools.

## How It Works

- Visitors browse products, sellers, offers, and community posts.
- Customers place and track orders; sellers manage stores and products.
- Staff handle support, moderation, and marketplace operations.

## Live Preview

- **Demo:** Not published.
- **Email:** Not published.
- **Password:** Not published.
- **Production:** https://armarketbd.com

## Architecture

The React frontend sends requests to the Express API, while a WebSocket connection handles real-time chat. The API coordinates the application services, which:

- Store application data in SQLite through Drizzle ORM.
- Manage uploaded files with FlyDrive, using local or S3-compatible storage.
- Send media, KYC, and notification tasks to background workers.

```mermaid
flowchart TD
    A[React Frontend] -->|HTTP API| B[Express API]
    A <-->|Live Chat| C[WebSocket Hub]
    B --> D[Application Services]
    C --> D
    D --> E[Drizzle ORM]
    E --> F[(SQLite Database)]
    D --> G[FlyDrive File Storage]
    G --> H[Local or S3 Storage]
    D --> I[Background Queues]
    I --> J[Media, KYC, and Notification Workers]
```

## Core Engineering

- **Authorization:** Backend middleware enforces authentication, role checks, staff permissions, and CSRF protection.
- **Storage abstraction:** FlyDrive provides local and S3-compatible storage, visibility controls, signed URLs, and test fakes.
- **Secure media workflows:** Upload validation and background image/KYC processing keep private documents separate from public assets.
- **Asynchronous processing:** WebSocket chat and background workers keep real-time communication and queued tasks separate from normal HTTP request handling.

## Performance

No reproducible load-test benchmark results are currently published; figures are not estimated.

| Users | Throughput | p95 Latency |
| -----: | ---------: | ----------: |
| Not measured | — | — |

## Documentation

- [Architecture](structure.md) — Current project structure and application responsibilities.
- **Performance** — Benchmark documentation is not yet published.
- [.env.example](.env.example) — Environment variables and configuration defaults.

## Tech Stack

| Layer | Technologies |
| ----- | ------------ |
| Backend | Node.js 22+, TypeScript, Express 4, WebSocket |
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4 |
| Database | SQLite, Drizzle ORM |
| Infrastructure | FlyDrive, local filesystem, S3-compatible storage, Sharp, background workers |

## Quick Start

**Requirements:** Node.js 22+, npm, and a supported Node.js SQLite runtime.

```bash
# Clone
git clone https://github.com/ARMarketBD/armarketbd.git
cd armarketbd

# Install
npm install

# Configure
cp .env.example .env

# Run
npm run dev
```

**Local:** http://localhost:3000 · **Live:** https://armarketbd.com

### Testing

```bash
npm test
```

## License

AR Market BD does not currently include a published LICENSE file. The license terms must be confirmed before describing the project as MIT-licensed.
