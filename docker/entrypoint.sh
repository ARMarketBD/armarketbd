#!/usr/bin/env bash
set -Eeuo pipefail

# PostgreSQL is optional at the container level until the application runtime
# selects the pgsql driver. It runs locally inside this same container.
if [[ "${SELF_HOSTED_POSTGRES:-false}" == "true" ]]; then
  PG_BIN="/usr/lib/postgresql/15/bin"
  PGDATA="${PGDATA:-/var/lib/postgresql/data/pgdata}"
  DB_DATABASE="${DB_DATABASE:-armarket}"
  DB_USERNAME="${DB_USERNAME:-armarket}"
  DB_PASSWORD="${DB_PASSWORD:-}"

  if [[ -z "$DB_PASSWORD" ]]; then
    echo "[postgres] DB_PASSWORD is required when SELF_HOSTED_POSTGRES=true" >&2
    exit 1
  fi

  # The Render disk is mounted at the parent path. Change ownership only on
  # the mount root and PostgreSQL data directory; recursive chown on every
  # boot would scan the entire database and cause long, avoidable restarts.
  mkdir -p "$(dirname "$PGDATA")" "$PGDATA"
  chown postgres:postgres "$(dirname "$PGDATA")" "$PGDATA"
  chmod 700 "$PGDATA"

  if [[ ! -s "$PGDATA/PG_VERSION" ]]; then
    echo "[postgres] Initializing persistent data directory..."
    gosu postgres "$PG_BIN/initdb" -D "$PGDATA" --auth-local=trust --auth-host=scram-sha-256
  fi

  echo "[postgres] Starting local PostgreSQL..."
  gosu postgres "$PG_BIN/pg_ctl" -D "$PGDATA" \
    -o "-h 127.0.0.1 -p ${DB_PORT:-5432} -c listen_addresses=127.0.0.1" \
    -w start

  stop_postgres() {
    echo "[postgres] Stopping PostgreSQL..."
    gosu postgres "$PG_BIN/pg_ctl" -D "$PGDATA" -m fast -w stop || true
  }
  trap stop_postgres EXIT INT TERM

  echo "[postgres] Waiting for database readiness..."
  ready=false
  for attempt in $(seq 1 30); do
    if gosu postgres "$PG_BIN/pg_isready" -h 127.0.0.1 -p "${DB_PORT:-5432}" >/dev/null 2>&1; then
      ready=true
      break
    fi
    sleep 2
  done
  if [[ "$ready" != "true" ]]; then
    echo "[postgres] PostgreSQL did not become ready within 60 seconds" >&2
    exit 1
  fi
  gosu postgres "$PG_BIN/pg_isready" -h 127.0.0.1 -p "${DB_PORT:-5432}"

  echo "[postgres] Ensuring application role and database exist..."
  gosu postgres "$PG_BIN/psql" -v ON_ERROR_STOP=1 -v app_user="$DB_USERNAME" \
    -v app_password="$DB_PASSWORD" -v app_database="$DB_DATABASE" postgres <<'SQL'
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'app_user', :'app_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user') \gexec
SELECT format('ALTER ROLE %I WITH LOGIN PASSWORD %L', :'app_user', :'app_password') \gexec
SELECT format('CREATE DATABASE %I OWNER %I', :'app_database', :'app_user')
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'app_database') \gexec
SQL
fi

echo "[app] Starting ARMarketBD..."
gosu node node --import tsx bootstrap/app.ts &
app_pid=$!
trap 'kill -TERM "$app_pid" 2>/dev/null || true' INT TERM
wait "$app_pid"
