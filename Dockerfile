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

# Run the application on Node.js so node:sqlite uses the supported runtime.
FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production
WORKDIR /app

COPY --from=build --chown=node:node /app /app

RUN mkdir -p /app/storage/data /app/storage/uploads /app/storage/private \
    && chown -R node:node /app/storage

USER node

EXPOSE 3000

CMD ["node", "--import", "tsx", "bootstrap/app.ts"]
