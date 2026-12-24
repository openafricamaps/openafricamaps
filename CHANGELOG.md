# Changelog

All notable changes to OpenAfricaMaps are documented in this file.
This project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- `GET /v1/geocode/reverse` returns `humanAddress`, a spoken-style address in 5 languages (`language`), and the landmark's `direction`. The landmark is now the best-known place nearby rather than the nearest one, using the new generated column `places.prominenceScore`.
- `GET /v1/navigation` names a landmark on turns without a street name ("turn right after Pharmacie X") and reads `departure_time`.
- `POST /v1/places/aggregate`: counts places by category inside a polygon or a radius. SDK: `aggregatePlaces()`.
- `REFRESH_TRAFFIC` job (`oam traffic`, or `refresh: true` on `routing/traffic-speeds`): applies segment speeds to the routing data in service without a rebuild. Sending no segments removes them.
- `/v1/map-matching` returns `segments`, one per continuous stretch of the track.
- Offline packs ship a SQLite search database (`<id>.search.sqlite`): localities with aliases, streets and places, with an FTS5 name index and an R-Tree. `GET /v1/offline/packs/:id/search` serves it with ETag and Range; the pack list exposes `search` and `searchUrl`. SDK: `offlinePackSearchUrl()`.
- Opt-in building footprints: `oam import-buildings <code> --file <path> [--replace]` loads Google Open Buildings (CSV) or Overture Buildings (GeoJSON) into the new `buildings` table, empty by default. `GET /v1/buildings` reads them by point or box, and `GET /v1/geocode/reverse?includeBuilding=true` adds the building at the point. SDK: `buildings()`, `reverse(…, { includeBuilding })`.
- SDK: `NavigationSession`, a dependency-free real-time navigation engine: route tracking, dynamic ETA, voice announcements, off-route detection, automatic rerouting with cooldown, and intermediate waypoints. `examples/navigation-simulator` shows it on a GPS courier in Bamako (not shipped in the npm package).
- Routing responses carry `meta.modeFallback` (`requested`, `used`, `message`) when no motorcycle, tricycle or truck engine answered and the result was computed for a car. Until now this happened silently. SDK: `ModeFallback` type on `meta`.
- SDK: `navigation()` accepts `destinationName`, and manoeuvre types cover every field the API returns.

### Changed
- `oam offline-pack` publishes every file at the end: a failed build leaves the previous pack untouched. Offline downloads honour `If-Range`, so a resumed download never mixes two builds.
- `GET /v1/places?q=` sorts by name relevance instead of id. A cursor issued by an earlier version for a text search is refused (`INVALID_CURSOR`).
- `/v1/places` lists are cached for 60 s and cleared after every import or custom place write; searches use new trigram indexes.
- Address search no longer reads every place of a type ("école hamdallaye") nor the whole table on three words or more: about twice the throughput on `/v1/search`, with the same results. Ties are now returned in a fixed order.

### Fixed
- `/v1/search` and `/v1/places?q=` understand a place type followed by a name or a neighbourhood: "pharmacie hamdallaye" lists the pharmacies of Hamdallaye instead of the nearest ones or places called "Hamdallaye". With `near` and no `radius`, such a search reaches 50 km instead of 5. Mosques and churches are told apart.
- `GET /v1/admin/console/overview` returned zero for every country, place and job counter.
- Isochrones use OSRM's real durations instead of a flat speed, and interpolate between sample rings.
- `/v1/map-matching` no longer drops everything after the first GPS gap.
- The urban traffic profile uses the time zone of the departure country instead of UTC.
- Overture deduplication runs one query per batch instead of one per place.
- SDK: `navigation()` and `reverse()` sent the language under a name the API ignores, so instructions were always in French.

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
