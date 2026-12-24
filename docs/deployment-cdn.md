# Production Deployment & CDN Caching Guide

## 1. TLS & Reverse Proxy with Caddy
Start the production compose override (requires `linux/amd64` host and `REDIS_PASSWORD` set in `.env`):

```bash
OAM_DOMAIN=maps.yourdomain.org OAM_TLS_EMAIL=ops@yourdomain.org \
  docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

`docker/Caddyfile` automatically:
- Provisions Let's Encrypt HTTPS certificates + HTTP/3 + zstd/gzip compression.
- Forwards `X-Real-IP` (make sure `TRUST_PROXY=1` is set on the `api` container).
- Blocks external access to `/metrics*` (private network ranges only).
- Sets `Cache-Control: public, max-age=3600, stale-while-revalidate=86400` on vector tiles, static maps, offline PMTiles packs, and bundled Noto fonts/sprites. `/v1/maps/styles*` is intentionally excluded from shared public caching because authenticated style responses may carry caller-scoped keys (`Cache-Control: private, no-store`, `Vary: Authorization`).

## 2. Cloudflare / BunnyCDN / Fastly Cache Rules
When fronting OpenAfricaMaps with a CDN:
- Enable **Range header pass-through** and caching for `GET /v1/tiles/basemap.pmtiles`, `GET /v1/offline/packs/*/download` and `GET /v1/offline/packs/*/search` so mobile clients and `pmtiles` JS range-readers hit edge POPs directly (`206 Partial Content`, `ETag` revalidation).
- Cache `/v1/tiles/basemap/*`, `/v1/tiles/admin/*`, `/v1/maps/static*`, and `/static/maps/*` at the edge. Both vector tile endpoints emit strong `ETag`s and respond `304 Not Modified` on revalidation.
- **Do not cache** `/v1/maps/styles*` (when API keys are enabled), `/v1/directions`, `/v1/optimize`, `/v1/geocode*`, `/v1/places*`, `/v1/admin/*`, or `/metrics` with shared public TTL.

## 3. Scoped Browser vs Server API Keys
Separate server keys from browser/mobile keys:
- `OAM_API_KEYS`: server-side full-access secrets (`Authorization: Bearer ...`).
- `OAM_PUBLIC_KEYS`: keys embedded in web/mobile apps, restricted automatically to `tiles,styles,geocode,places` scopes and enforced against `OAM_KEY_ALLOWED_ORIGINS` (`Origin`/`Referer` hostnames + `*.domain` wildcards).
- `OAM_API_KEYS_FILE`: JSON file hot-reloaded on `mtimeMs` changes (every 15 s) for zero-downtime key rotation.
- Dynamic keys can also be managed via `/v1/admin/console/keys` (`OAM_ADMIN_TOKEN`, minimum 32 characters in production).

## 4. Health Probes & Observability
- **Liveness**: `GET /health/live` (HTTP 200 without touching dependencies).
- **Readiness**: `GET /health/ready` (HTTP 200 with installed `READY` country codes, or HTTP 503 if PostgreSQL is unreachable).
- **Deep status**: `GET /health` (PostgreSQL, Redis, active basemap version, OSRM car/moto).
- **Metrics**: `GET /metrics` (Prometheus text format). In `NODE_ENV=production`, `/metrics` fails closed unless `OAM_METRICS_TOKEN` is set and sent via `Authorization: Bearer <token>`.
- **Structured logs**: set `LOG_FORMAT=json` for ELK/Loki/Vector ingestion (enabled automatically in `docker-compose.prod.yml`).
