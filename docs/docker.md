# Docker Deployment

AR Market includes a Docker Compose setup for local use and a Render Blueprint for a free demo deployment.

## Local Docker

Requirements: Docker Engine and the Docker Compose plugin.

Start the application:

```bash
docker compose up -d --build
```

Open http://localhost:3000.

Docker Compose creates a persistent volume for the SQLite database, uploads, and application files. No separate database container or environment file is required. The default JWT secret is for local development only.

Stop the application:

```bash
docker compose down
```

The data volume is preserved. To remove the application and its data, run `docker compose down -v`.

## Render Free

1. Open the Render Blueprint deployment flow and connect this repository.
2. Select the repository's `render.yaml` Blueprint and deploy.

The Blueprint builds the Docker image, generates a JWT secret, and prompts you to provide `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` as secret environment values. Use a valid email and a unique password of at least 16 characters. On the first production startup, the app creates that email as the super-admin if it does not already exist. Later restarts do not reset or change the existing account's password. No database service, shell access, or manual CLI command is required.

**Free-instance limitation:** Render's filesystem is ephemeral. The SQLite database, uploads, and other local files can be lost when the service restarts, redeploys, or spins down. This deployment is for demos and previews, not persistent production data. Use persistent infrastructure and external object storage before handling real customer or marketplace data.

## Runtime

The container runs the Express API, React frontend, WebSocket server, and the background workers already started by the application. It binds to `0.0.0.0` and uses Render's `PORT` automatically; local Compose maps port 3000.
