#!/usr/bin/env bash
# Proves that the container runs the app itself on its own PostgreSQL server, and that data survives
# a restart, a crash of the database and a hard kill. Uses a separate Compose project, which it removes.
set -Eeuo pipefail
cd "$(dirname "$0")/.."

export COMPOSE_PROJECT_NAME="${SMOKE_PROJECT:-armarket-smoke}"
export APP_HOST_PORT="${APP_HOST_PORT:-3999}"
export DB_CONNECTION=pgsql SELF_HOSTED_POSTGRES=true DB_PASSWORD="smoke's \"test\" password"
export DB_URL="" DB_HOST="" DB_PORT="" DB_DATABASE="" DB_USERNAME=""
export BOOTSTRAP_ADMIN_EMAIL=smoke@example.test BOOTSTRAP_ADMIN_PASSWORD=only-for-the-smoke-test
base="http://127.0.0.1:${APP_HOST_PORT}"

fail() { echo "FAILED: $*" >&2; docker compose logs --tail 80 app >&2 || true; exit 1; }
# Production settings, as on Render.
export COMPOSE_FILE=compose.yaml:docker/compose.smoke.yaml
trap 'docker compose down -v --remove-orphans >/dev/null 2>&1' EXIT

ready() {
  for _ in $(seq 1 120); do
    if curl -fs "$base/api/health" 2>/dev/null | grep -q '"driver":"pgsql","status":"ok"'; then return 0; fi
    sleep 0.5
  done
  fail "the app did not become ready on PostgreSQL ($1)"
}
sql() { docker compose exec -T app gosu postgres psql -d armarket -At -c "$1" | tr -d '\r'; }
# Writes through the public API, then looks for the row in PostgreSQL.
write() {
  local code
  code="$(curl -s -o /dev/null -w '%{http_code}' -H 'content-type: application/json' "$base/api/analytics/track" \
    -d "{\"event_type\":\"page_view\",\"page_path\":\"/$1\"}")"
  [[ "$code" == "201" ]] || fail "writing $1 answered $code"
  stored "$1" "after writing it"
}
stored() { [[ "$(sql "SELECT COUNT(*) FROM analytics_events WHERE page_path = '/$1'")" == "1" ]] || fail "$1 is not in PostgreSQL ($2)"; }
sign_in() {
  local code
  code="$(curl -s -o /dev/null -w '%{http_code}' -H 'content-type: application/json' "$base/api/auth/login" \
    -d "{\"email\":\"$BOOTSTRAP_ADMIN_EMAIL\",\"password\":\"$BOOTSTRAP_ADMIN_PASSWORD\"}")"
  [[ "$code" == "200" ]] || fail "sign-in answered $code ($1)"
}

docker compose up -d ${SMOKE_UP_ARGS---build}
ready "first start"
sign_in "first start"
write first
[[ -z "$(docker compose exec -T app sh -c 'find /app/storage /tmp -name "*.db" -o -name "*.sqlite"')" ]] || fail "the app created a SQLite file"
if docker compose exec -T --user node app psql -h /var/run/postgresql -U postgres -c 'SELECT 1' >/dev/null 2>&1; then
  fail "the app user can enter PostgreSQL without a password"
fi
echo "ok: the app writes to PostgreSQL"

docker compose restart app
ready "restart"
stored first "restart"
sign_in "restart"
logs="$(docker compose logs --no-color app)"
order="$(grep -oE 'HTTP server closed|Stopping PostgreSQL|database system is shut down' <<<"$logs" | tr '\n' ',')"
[[ "$order" == *"HTTP server closed,Stopping PostgreSQL,database system is shut down"* ]] || fail "wrong shutdown order: $order"
grep -q "was not properly shut down" <<<"$logs" && fail "PostgreSQL was not shut down cleanly"
echo "ok: clean shutdown in order, data kept"

docker compose exec -T --user postgres app sh -c 'kill -9 "$(head -1 "$PGDATA/postmaster.pid")"' || true
sleep 3
ready "PostgreSQL crash"
stored first "PostgreSQL crash"
write second
echo "ok: recovers when PostgreSQL crashes"

docker compose kill app
docker compose up -d --no-build
ready "hard kill"
stored second "hard kill"
echo "ok: recovers after a hard kill"

docker compose stop app
state="$(docker inspect --format '{{.State.ExitCode}}' "$(docker compose ps -aq app)")"
[[ "$state" == "0" ]] || fail "the container stopped with exit code $state"
docker compose logs --no-color app | grep -qF "smoke's" && fail "the password is in the log"
echo "ok: stops with exit code 0"
