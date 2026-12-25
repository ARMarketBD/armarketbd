# Build dependencies and frontend assets with the repository's locked Bun dependencies.
FROM oven/bun:1.4 AS build

WORKDIR /app

# The package prepare script configures Git hooks during dependency installation.
RUN apt-get update && apt-get install -y --no-install-recommends git \
    && rm -rf /var/lib/apt/lists/*

COPY package.json bun.lock ./
RUN git init \
    && bun install --frozen-lockfile \
    && rm -rf .git

COPY . .
# Vite reads .env, not .env.example; load the documented defaults for the build only.
RUN cp .env.example .env \
    && bun run build \
    && rm .env

# Run Node.js and PostgreSQL in the same container. PostgreSQL data must be
# mounted on durable storage when SELF_HOSTED_POSTGRES is enabled.
FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production
WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends postgresql-15 gosu \
    && rm -rf /var/lib/apt/lists/*

COPY --from=build --chown=node:node /app /app
COPY docker/entrypoint.sh /usr/local/bin/armarket-entrypoint
RUN chmod 0755 /usr/local/bin/armarket-entrypoint \
    && mkdir -p /app/storage/data /app/storage/uploads /app/storage/private /var/lib/postgresql/data \
    && chown -R node:node /app/storage \
    && chown -R postgres:postgres /var/lib/postgresql

EXPOSE 3000 5432

ENTRYPOINT ["/usr/local/bin/armarket-entrypoint"]
