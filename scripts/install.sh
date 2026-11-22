#!/usr/bin/env bash
set -euo pipefail

# OpenAfricaMaps one-command self-hosted installer (VPS Light: car + moto + protomaps)
# Usage: ./scripts/install.sh [country-iso2 ...]
# Example: ./scripts/install.sh ml sn ci

COUNTRIES=("${@:-ml}")
DATA_DIR="${OAM_DATA_DIR:-./data}"

echo "==> Checking prerequisites (docker, compose)..."
if ! command -v docker >/dev/null 2>&1; then
  echo "Error: Docker is required. Install Docker Desktop / Engine first." >&2
  exit 1
fi
if ! docker compose version >/dev/null 2>&1; then
  echo "Error: 'docker compose' plugin is required." >&2
  exit 1
fi

mkdir -p "$DATA_DIR"/{extracts,osrm,tiles,offline,sources,tmp}

if [ ! -f .env ]; then
  echo "==> Creating .env from .env.example with random secrets..."
  (
    umask 077
    cp .env.example .env
    chmod 600 .env
    if command -v openssl >/dev/null 2>&1; then
      export PG_PASS="$(openssl rand -hex 24)"
      export REDIS_PASS="$(openssl rand -hex 24)"
      export ADMIN_TOK="$(openssl rand -hex 32)"
      export METRICS_TOK="$(openssl rand -hex 24)"
      export API_KEY="oam_live_$(openssl rand -hex 32)"
      awk '
        /^POSTGRES_PASSWORD=/ { print "POSTGRES_PASSWORD=" ENVIRON["PG_PASS"]; next }
        /^DATABASE_URL=/      { print "DATABASE_URL=postgresql://postgres:" ENVIRON["PG_PASS"] "@localhost:5433/oam?schema=public"; next }
        /^REDIS_PASSWORD=/    { print "REDIS_PASSWORD=" ENVIRON["REDIS_PASS"]; next }
        /^REDIS_URL=/         { print "REDIS_URL=redis://:" ENVIRON["REDIS_PASS"] "@localhost:6379"; next }
        /^OAM_ADMIN_TOKEN=/   { print "OAM_ADMIN_TOKEN=" ENVIRON["ADMIN_TOK"]; next }
        /^OAM_METRICS_TOKEN=/ { print "OAM_METRICS_TOKEN=" ENVIRON["METRICS_TOK"]; next }
        /^OAM_API_KEYS=/      { print "OAM_API_KEYS=" ENVIRON["API_KEY"]; next }
        { print }
      ' .env > .env.tmp && mv .env.tmp .env && chmod 600 .env
      echo "    Generated PostgreSQL, Redis, Admin, Metrics and initial API key secrets in .env (chmod 600)."
    fi
  )
fi

echo "==> Starting Postgres, Redis, OSRM (car + moto), API and Worker..."
docker compose up -d postgres redis osrm-car osrm-moto api worker

echo "==> Running database migrations and seed..."
docker compose exec -T api npx prisma migrate deploy
docker compose exec -T api node dist-ops/prisma/seed.js || true

echo "==> Running pre-flight checks (oam doctor)..."
docker compose exec -T worker oam doctor || true

echo "==> Installing requested countries: ${COUNTRIES[*]}"
docker compose exec -T worker oam add "${COUNTRIES[@]}" || true

for c in "${COUNTRIES[@]}"; do
  echo "==> Importing country '$c' (boundaries, localities, streets, places, routing, tiles)..."
  docker compose exec -T worker oam import "$c" --wait
done

API_PORT="${API_PORT:-3000}"
echo ""
echo "OpenAfricaMaps is ready!"
echo "  API root:   http://localhost:${API_PORT}/v1"
echo "  Swagger:    http://localhost:${API_PORT}/v1/docs"
echo "  Metrics:    http://localhost:${API_PORT}/metrics"
