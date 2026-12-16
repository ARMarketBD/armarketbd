# AR Market BD

A multi-vendor marketplace connecting customers with retailers, wholesalers, and importers.

AR Market BD brings product discovery, seller storefronts, customer accounts, order management, and marketplace operations into one platform. It combines commerce workflows with community features and role-specific workspaces for customers, sellers, staff, and administrators.

## Core Features

- **Multi-vendor commerce:** Retail, wholesale, and importer product discovery, seller stores, carts, checkout, and order tracking.
- **Role-based workspaces:** Customer, seller, staff, and administrator experiences with granular permissions.
- **Market Feed:** Social-style posts, profiles, seller follows, discovery, notifications, and moderation.
- **Accounts and security:** Registration, OTP, password recovery, optional two-factor authentication, token sessions, and account controls.
- **Support and operations:** Real-time chat, seller KYC, inventory, analytics, commissions, notifications, and IVR workflows.

## How It Works

1. Visitors discover products, sellers, offers, and community content.
2. Customers authenticate, manage carts, place orders, and track fulfilment; sellers manage their stores and products.
3. Authorized staff manage marketplace operations, customer support, moderation, and platform workflows.

## Live Preview

- **Demo:** Not published.
- **Email:** Not published.
- **Password:** Not published.
- **Production:** https://armarketbd.com

## Architecture

The React/Vite frontend communicates with an Express API over HTTP and a WebSocket hub for real-time messaging. Backend services use Drizzle ORM with SQLite, FlyDrive storage for local and S3-compatible files, and background workers for media, KYC, and notification tasks.

```mermaid
flowchart TD
    A[React / Vite Client] -->|REST| B[Express API]
    A <-->|WebSocket| C[Chat Hub]
    B --> D[Application Services]
    C --> D
    D --> E[Drizzle ORM]
    E --> F[(SQLite)]
    D --> G[FlyDrive Storage]
    G --> H[Local / S3-compatible]
    D --> I[Background Queues]
    I --> J[Media / KYC / Notification Workers]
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
