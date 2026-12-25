#!/usr/bin/env bash
set -Eeuo pipefail

# Starts the app and, when SELF_HOSTED_POSTGRES=true, a PostgreSQL server in the same container.
# If either process ends, the other is stopped and the container exits, so that the platform restarts both.
# On shutdown the app stops first, because it still writes, and PostgreSQL after it.

app_pid=""
postgres_pid=""
stopping=false

# Some platforms, such as Render, do not let root signal the processes of other users (no CAP_KILL). There
# `kill -0` fails for a healthy process, so look in /proc, and send signals as the user that owns the process.
is_running() { [[ -d "/proc/$1" ]]; }
send_signal() { # signal, pid, user
  kill "-$1" "$2" 2>/dev/null || gosu "$3" bash -c 'kill "-$1" "$2"' _ "$1" "$2" 2>/dev/null || true
}

stop_all() {
  if [[ -n "$app_pid" ]] && is_running "$app_pid"; then
    send_signal TERM "$app_pid" node
    wait_for_exit "$app_pid"
  fi
  if [[ -n "$postgres_pid" ]] && is_running "$postgres_pid"; then
    echo "[postgres] Stopping PostgreSQL..."
    # SIGINT is PostgreSQL's "fast" shutdown: it ends open sessions and writes everything to disk.
    send_signal INT "$postgres_pid" postgres
    wait_for_exit "$postgres_pid"
  fi
}

# `wait` returns early when a signal arrives, so repeat it until the process is really gone.
wait_for_exit() {
  while is_running "$1"; do
    wait "$1" 2>/dev/null || true
  done
}

trap stop_all EXIT
trap 'stopping=true' INT TERM

if [[ "${SELF_HOSTED_POSTGRES:-false}" == "true" ]]; then
  PG_BIN="/usr/lib/postgresql/15/bin"
  PGDATA="${PGDATA:-/var/lib/postgresql/data/pgdata}"
  # The app reads the same values, so its defaults must be the ones used here.
  export DB_HOST="${DB_HOST:-127.0.0.1}"
  export DB_PORT="${DB_PORT:-5432}"
  export DB_DATABASE="${DB_DATABASE:-armarket}"
  export DB_USERNAME="${DB_USERNAME:-armarket}"
  export DB_PASSWORD="${DB_PASSWORD:-}"

  if [[ -z "$DB_PASSWORD" ]]; then
    echo "[postgres] DB_PASSWORD is required when SELF_HOSTED_POSTGRES=true" >&2
    exit 1
  fi
  if [[ "${DB_CONNECTION:-sqlite}" != "pgsql" ]]; then
    echo "[postgres] Warning: DB_CONNECTION is '${DB_CONNECTION:-sqlite}', so the app does not use this PostgreSQL server." >&2
  fi

  # The Render disk is mounted at the parent path. Change ownership only on
  # the mount root and PostgreSQL data directory; recursive chown on every
  # boot would scan the entire database and cause long, avoidable restarts.
  mkdir -p "$(dirname "$PGDATA")" "$PGDATA"
  chown postgres:postgres "$(dirname "$PGDATA")" "$PGDATA"
  chmod 700 "$PGDATA"

  if [[ ! -s "$PGDATA/PG_VERSION" ]]; then
    echo "[postgres] Initializing persistent data directory..."
    # "peer" lets only the postgres system user use the local socket, so the app needs its password.
    gosu postgres "$PG_BIN/initdb" -D "$PGDATA" --encoding=UTF8 --locale=C.UTF-8 \
      --auth-local=peer --auth-host=scram-sha-256
  fi

  echo "[postgres] Starting local PostgreSQL..."
  gosu postgres "$PG_BIN/postgres" -D "$PGDATA" -p "$DB_PORT" -c listen_addresses=127.0.0.1 &
  postgres_pid=$!

  echo "[postgres] Waiting for database readiness..."
  ready=false
  for _ in $(seq 1 120); do
    if [[ "$stopping" == "true" ]]; then exit 0; fi
    if ! is_running "$postgres_pid"; then break; fi
    if gosu postgres "$PG_BIN/pg_isready" -q -h 127.0.0.1 -p "$DB_PORT"; then
      ready=true
      break
    fi
    sleep 0.5
  done
  if [[ "$ready" != "true" ]]; then
    echo "[postgres] PostgreSQL did not become ready. See its messages above." >&2
    exit 1
  fi

  echo "[postgres] Ensuring application role and database exist..."
  gosu postgres "$PG_BIN/psql" -q -v ON_ERROR_STOP=1 -p "$DB_PORT" postgres <<'SQL'
\getenv app_user DB_USERNAME
\getenv app_password DB_PASSWORD
\getenv app_database DB_DATABASE
SELECT format('CREATE ROLE %I LOGIN', :'app_user')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user') \gexec
SELECT format('ALTER ROLE %I WITH LOGIN PASSWORD %L', :'app_user', :'app_password') \gexec
SELECT format('CREATE DATABASE %I OWNER %I', :'app_database', :'app_user')
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'app_database') \gexec
SQL
fi

if [[ "$stopping" == "true" ]]; then exit 0; fi

echo "[app] Starting ARMarketBD..."
gosu node node --import tsx bootstrap/app.ts &
app_pid=$!

# Returns when a process ends or a stop signal arrives.
status=0
wait -n "$app_pid" ${postgres_pid:+"$postgres_pid"} || status=$?

if [[ "$stopping" == "true" ]]; then
  stop_all
  status=0
  wait "$app_pid" 2>/dev/null || status=$?
  if [[ "$status" == "127" ]]; then status=0; fi
else
  echo "[container] A process ended with status $status. Stopping the container." >&2
  if [[ "$status" == "0" ]]; then status=1; fi
fi
exit "$status"
