#!/usr/bin/env bash
# Run the packaged server with an empty, isolated database before any VPS update.
set -euo pipefail
id="quiz-smoke-$$"
cleanup() {
  docker rm -f "$id-api" "$id-db" >/dev/null 2>&1 || true
  docker network rm "$id" >/dev/null 2>&1 || true
}
docker network create --internal "$id" >/dev/null
trap cleanup EXIT
export POSTGRES_PASSWORD SECRET_KEY ADMIN_BOOTSTRAP_PASSWORD
POSTGRES_PASSWORD=$(openssl rand -hex 24)
SECRET_KEY=$(openssl rand -hex 32)
ADMIN_BOOTSTRAP_PASSWORD=$(openssl rand -hex 20)
docker run -d --name "$id-db" --network "$id" --tmpfs /var/lib/postgresql/data \
  -e POSTGRES_PASSWORD -e POSTGRES_DB=quiz_db postgres:16-alpine >/dev/null
for _ in {1..45}; do
  if docker exec "$id-db" pg_isready -q -h 127.0.0.1 -U postgres -d quiz_db; then break; fi
  sleep 1
done
docker run -d --name "$id-api" --network "$id" -e POSTGRES_SERVER="$id-db" \
  -e POSTGRES_PASSWORD -e SECRET_KEY -e ADMIN_BOOTSTRAP_PASSWORD \
  -e ROOT_PATH=/quiz -e TRUST_PROXY=true quiz-server:ci >/dev/null
for _ in {1..30}; do
  if docker exec "$id-api" curl -fs http://localhost:8000/health \
    | node -e 'const h = JSON.parse(require("fs").readFileSync(0, "utf8") || "{}"); process.exit(h.status === "ok" && h.backend === "rust" ? 0 : 1)' >/dev/null; then
    count=$(docker exec "$id-db" psql -XAt -U postgres -d quiz_db -c 'SELECT count(*) FROM _sqlx_migrations WHERE success')
    test "$count" -eq "$(find backend/migrations -name '*.sql' | wc -l)"
    echo "Rust API healthy, $count migrations applied"
    exit 0
  fi
  if [[ "$(docker inspect -f '{{.State.Running}}' "$id-api")" != true ]]; then break; fi
  sleep 1
done
docker logs "$id-api"
exit 1
