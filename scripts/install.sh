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
  cp .env.example .env
  if command -v openssl >/dev/null 2>&1; then
    PG_PASS=$(openssl rand -hex 16)
    ADMIN_TOK=$(openssl rand -hex 24)
    API_KEY="oam_live_$(openssl rand -hex 18)"
    sed -i.bak "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=${PG_PASS}/" .env
    sed -i.bak "s|^DATABASE_URL=.*|DATABASE_URL=postgresql://postgres:${PG_PASS}@localhost:5433/oam?schema=public|" .env
    sed -i.bak "s/^OAM_ADMIN_TOKEN=.*/OAM_ADMIN_TOKEN=${ADMIN_TOK}/" .env
    sed -i.bak "s/^OAM_API_KEYS=.*/OAM_API_KEYS=${API_KEY}/" .env
    rm -f .env.bak
    echo "    Generated admin token and initial API key in .env."
  fi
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
