# Docker Deployment

AR Market includes a Docker Compose setup for local use and a Render Blueprint.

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

## PostgreSQL inside the container

The image contains a PostgreSQL 15 server. Turn it on and select it for the app:

```bash
DB_CONNECTION=pgsql SELF_HOSTED_POSTGRES=true DB_PASSWORD=choose-one docker compose up -d --build
```

- Both settings are needed. `SELF_HOSTED_POSTGRES` alone starts a server that the app does not use, and logs a warning.
- Data is in the `armarket-postgres` volume at `/var/lib/postgresql/data`. The server listens only inside the container.
- The app starts after PostgreSQL is ready. On stop, the app closes first and PostgreSQL second; allow 40 seconds.
- If either process ends, the container exits and its restart policy starts both again.
- Changing `DB_PASSWORD` changes the password of the database role at the next start.
- Back up with `docker compose exec -T app gosu postgres pg_dump armarket > backup.sql`.

`docker/smoke-test.sh` checks all of this in a separate Compose project.

For a server elsewhere, leave `SELF_HOSTED_POSTGRES` unset:

```bash
DB_CONNECTION=mysql DB_URL=mysql://user:password@db.example.com:3306/armarket docker compose up -d --build
```

## Render

1. Open the Render Blueprint deployment flow and connect this repository.
2. Select the repository's `render.yaml` Blueprint and deploy.

The Blueprint builds the Docker image, generates a JWT secret, and prompts you to provide `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` as secret environment values. Use a valid email and a unique password of at least 16 characters. On the first production startup, the app creates that email as the super-admin if it does not already exist. Later restarts do not reset or change the existing account's password. No database service, shell access, or manual CLI command is required.

The Blueprint asks for the paid Starter plan with a 10 GB disk, because a disk is not available on the free plan. Applying it can change the bill.

It starts PostgreSQL on that disk, but **the app still uses SQLite** in `/tmp`, which is lost at each restart or deploy. To switch, after approval:

1. Check in the Render dashboard that the service has its disk at `/var/lib/postgresql/data`.
2. Save whatever must be kept from the current SQLite database. The app does not copy it over.
3. Set `DB_CONNECTION` to `pgsql` and deploy.
4. Check that `/api/health` answers `"driver":"pgsql"`, restart the service, and check that new data is still there.

Uploads and other files are not on that disk. Use external object storage for them. To go back, set `DB_CONNECTION` to `sqlite`; the PostgreSQL data stays on the disk.

## Runtime

The container runs the Express API, React frontend, WebSocket server, and the background workers already started by the application. It binds to `0.0.0.0` and uses Render's `PORT` automatically; local Compose maps port 3000.
