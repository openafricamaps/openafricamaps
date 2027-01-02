#!/usr/bin/env bash
set -euo pipefail

# OpenAfricaMaps one-command self-hosted installer (VPS Light: car + moto + protomaps)
# Usage: ./scripts/install.sh [country-iso2 ...]
# Example: ./scripts/install.sh ml sn ci
# When a port is taken: API_PORT=3005 POSTGRES_PORT=5434 ./scripts/install.sh ml
# (also REDIS_PORT, OSRM_CAR_PORT, OSRM_MOTO_PORT). A new .env keeps them.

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
if [ "$(id -u)" -eq 0 ]; then
  chown -R 1000:1000 "$DATA_DIR"
elif [ "$(id -u)" -ne 1000 ]; then
  echo "Note: worker runs as UID 1000. Ensure '$DATA_DIR' is writable by UID 1000 if imports report EACCES."
fi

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
      export PG_PORT="${POSTGRES_PORT:-5433}" CAR_PORT="${OSRM_CAR_PORT:-5001}" MOTO_PORT="${OSRM_MOTO_PORT:-5003}"
      awk '
        /^POSTGRES_PASSWORD=/ { print "POSTGRES_PASSWORD=" ENVIRON["PG_PASS"]; next }
        /^DATABASE_URL=/      { print "DATABASE_URL=postgresql://postgres:" ENVIRON["PG_PASS"] "@localhost:" ENVIRON["PG_PORT"] "/oam?schema=public"; next }
        /^OSRM_BASE_URL=/     { print "OSRM_BASE_URL=http://localhost:" ENVIRON["CAR_PORT"]; next }
        /^OSRM_MOTO_URL=/     { print "OSRM_MOTO_URL=http://localhost:" ENVIRON["MOTO_PORT"]; next }
        /^REDIS_PASSWORD=/    { print "REDIS_PASSWORD=" ENVIRON["REDIS_PASS"]; next }
        /^OAM_ADMIN_TOKEN=/   { print "OAM_ADMIN_TOKEN=" ENVIRON["ADMIN_TOK"]; next }
        /^OAM_METRICS_TOKEN=/ { print "OAM_METRICS_TOKEN=" ENVIRON["METRICS_TOK"]; next }
        /^OAM_API_KEYS=/      { print "OAM_API_KEYS=" ENVIRON["API_KEY"]; next }
        { print }
      ' .env > .env.tmp && mv .env.tmp .env && chmod 600 .env
      echo "    Generated PostgreSQL, Redis, Admin, Metrics and initial API key secrets in .env (chmod 600)."
    fi
    # The ports given to this command are also needed by the next `docker compose up`.
    for name in API_PORT POSTGRES_PORT REDIS_PORT OSRM_CAR_PORT OSRM_MOTO_PORT; do
      if [ -n "${!name:-}" ]; then echo "$name=${!name}" >> .env; fi
    done
  )
fi

if [ "${OAM_BUILD_LOCAL:-false}" = "true" ]; then
  echo "==> Building API and Worker images locally..."
  docker compose build api worker
else
  echo "==> Pulling prebuilt images (falls back to local build if unavailable)..."
  docker compose pull postgres redis osrm-car osrm-moto || true
  if ! docker compose pull api worker; then
    echo "    Prebuilt api/worker images unavailable; building locally..."
    docker compose build api worker
  fi
fi

echo "==> Starting Postgres, Redis, API (migrations + seed) and Worker..."
docker compose up -d --wait postgres redis api worker

echo "==> Starting OSRM routing services (car + moto)..."
docker compose up -d osrm-car osrm-moto

echo "==> Running pre-flight checks (oam doctor)..."
docker compose exec -T worker oam doctor || true

echo "==> Installing requested countries: ${COUNTRIES[*]}"
docker compose exec -T worker oam add "${COUNTRIES[@]}" || true

LAST_INDEX=$(( ${#COUNTRIES[@]} - 1 ))
for i in "${!COUNTRIES[@]}"; do
  c="${COUNTRIES[$i]}"
  if [ "$i" -lt "$LAST_INDEX" ]; then
    echo "==> Importing country '$c' (boundaries, localities, streets, places)..."
    docker compose exec -T worker oam import "$c" --no-follow-ups --wait
  else
    echo "==> Importing country '$c' (then building routing + basemap for all countries)..."
    docker compose exec -T worker oam import "$c" --wait
  fi
done

# As Docker Compose does: the environment first, then .env.
API_PORT="${API_PORT:-$(sed -n 's/^API_PORT=//p' .env | tail -n 1)}"
API_PORT="${API_PORT:-3000}"
echo ""
echo "OpenAfricaMaps is ready!"
echo "  API root:    http://localhost:${API_PORT}/v1"
echo "  Health:      http://localhost:${API_PORT}/health"
echo "  Readiness:   http://localhost:${API_PORT}/health/ready"
echo "  Admin:       http://localhost:${API_PORT}/admin (code: OAM_ADMIN_TOKEN in .env)"
echo ""
echo "Your generated API key is stored in .env (chmod 600):"
echo "  API_KEY=\$(grep '^OAM_API_KEYS=' .env | cut -d= -f2-)"
echo "  curl -H \"Authorization: Bearer \$API_KEY\" \"http://localhost:${API_PORT}/v1/regions/countries\""
echo ""
echo "Note: Swagger (/v1/docs) is disabled by default in production (set OAM_SWAGGER_ENABLED=true to enable)."
echo "      Prometheus /metrics requires Authorization: Bearer <OAM_METRICS_TOKEN>."
