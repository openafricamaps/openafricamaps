# Changelog

All notable changes to OpenAfricaMaps are documented in this file.
This project follows [Semantic Versioning](https://semver.org/).

## [1.0.0-rc.1] - 2026-12-08

### Added
- **Self-Hosted Geospatial Core for Africa (54 countries)** on PostgreSQL 16 + PostGIS 3.4, Redis 7, OSRM MLD, and NestJS 11 (`linux/amd64`, VPS Light footprint ~2 GB RAM at rest).
- **Geocoding & Search**: multilingual forward/autocomplete/batch geocoding, neighbourhood-level reverse geocoding (`COD-AB` → `geoBoundaries` → `OSM` cascade + 2.5 km Voronoi localities + nearby landmarks + Google Plus Codes).
- **Places**: OSM POIs (nodes, closed ways, relations), Overture Maps Places importer (`oam import-overture`), custom places CRUD, opening hours (`?openNow=true`), and corridor search (`POST /v1/places/along-route`).
- **Africa-Calibrated Routing**: OSRM `car` and `motorcycle` profiles by default (`tricycle`, `truck`, `foot`, `bicycle` opt-in via `--profile full`), `avoid` rules, turn-by-turn voice instructions (`fr`, `en`, `ar`, `pt`, `sw`), ETA, distance matrix, TSP optimization, snap-to-road, map matching, and isochrones.
- **Self-Hosted Maps & Offline**: Protomaps v4 daily PMTiles extract (default) or local Planetiler OpenMapTiles build, self-hosted Noto Sans fonts & POI sprites, SVG/PNG/WebP (`1x`/`2x`) static maps, and downloadable offline PMTiles packs with HTTP Range support.
- **Operations, Security & Distribution**:
  - Hardened non-root containers (`Dockerfile`, `docker/worker.Dockerfile`), `read_only: true` API runtime, `cap_drop: ALL`, Caddy automatic TLS override, and fail-closed production authentication (`ApiKeyGuard`, `AdminTokenGuard`, `/metrics` Bearer auth).
  - Prebuilt GHCR image support in `docker-compose.yml` + hardened one-command `./scripts/install.sh`.
  - Readiness probe `GET /health/ready` (HTTP 503 when PostgreSQL is unavailable) and automatic Redis cache invalidation after imports, routing rebuilds, and basemap builds.
  - Reliable `oam import <code> --wait` tracking when jobs are claimed by the background worker.
  - Official zero-dependency TypeScript SDK (`@openafricamaps/sdk`) packaged in dual ESM + CommonJS format with MapLibre helper and Google Maps / Mapbox drop-in adapters.
