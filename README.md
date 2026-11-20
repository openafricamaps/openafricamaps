# OpenAfricaMaps

**Mapping Africa. Empowering developers.**

OpenAfricaMaps is a self-hosted geospatial stack built on
[OpenStreetMap](https://www.openstreetmap.org). From a country code, it
imports OSM data and serves geocoding, reverse geocoding down to the
neighbourhood, place search, routing for car, motorbike, tricycle and truck,
distance matrices and vector maps.

> **Status: v0.3 — full open-source headless Maps API & geospatial backend platform.** Covers all 54 African countries with boundary cascade (`COD-AB` → `geoBoundaries` → `OSM`), multilingual geocoding & Plus Codes, 6 routing modes (`driving`, `motorcycle`, `tricycle`, `truck`, `walking`, `cycling`) across OSRM & optional Valhalla, TSP route optimization, snap-to-road, Overture Maps + custom places, self-hosted vector & **satellite/hybrid** maps, **SVG / PNG / WebP** static maps (`1x`/`2x`), **elevation / slope profiles** (Terrarium DEM / Open-Meteo), **street-level imagery** (Panoramax / Mapillary), **PostGIS geofencing with HMAC webhooks & SSE real-time fleet tracking**, downloadable offline PMTiles packs, GTFS public transit, scoped dynamic API keys & usage metrics (`/v1/admin/console/*`), Prometheus metrics, Swagger OpenAPI (`/v1/docs`), and TypeScript SDK (`@openafricamaps/sdk`, 47 methods). This repository is backend-only; any web console or admin UI lives in a separate frontend project.

[Français plus bas](#en-français)

## Why

Building a location-based app in Africa usually means paying for a commercial maps API (Google Maps, Mapbox) or wiring half a dozen geospatial services by hand. OpenAfricaMaps gives you an Africa-first sovereign stack:

- **Motorbike, tricycle, truck, walking & cycling routing** calibrated for African urban and rural speeds, `avoid` rules (`tolls`, `ferries`, `highways`, `unpaved`), left/right driving side per country, and turn-by-turn voice instructions in `fr`, `en`, `ar`, `pt`, and `sw`.
- **Neighbourhood-level reverse geocoding**: resolves admin areas, 2.5 km Voronoi locality polygons, nearby landmarks, and Google Plus Codes (`7C4HJXQ9+22`) even where streets are unnamed.
- **No third-party runtime dependencies**: vector & satellite tiles, SVG/PNG/WebP static maps, DEM elevation, offline packs, Noto fonts (Latin, Arabic, Ethiopic, Tifinagh, N'Ko, Vai), and POI sprites are all self-hosted.
- **Geofencing, live fleet tracking & Admin API**: PostGIS polygon geofences (`ENTER`/`EXIT`/`DWELL`), SSE streams, HMAC webhooks, plus dynamic scoped API keys, usage/billing metrics, and catalog management via `/v1/admin/*` for any external frontend console.
- **Drop-in SDK migration**: `@openafricamaps/sdk` ships Google Maps and Mapbox compatibility adapters plus `MapLibre` helpers.

## What it serves

| Area | Endpoints (under `/v1` unless noted) | Engine |
| :--- | :--- | :--- |
| Geocoding & Search | `/geocode`, `/geocode/batch`, `/geocode/autocomplete`, `/geocode/reverse`, `/geocode/reverse/batch`, `/search` | PostGIS + Plus Codes |
| Places | `/places`, `/places/along-route`, `/places/{id}`, `/places/categories` (`?openNow=true`) | PostGIS (OSM, Overture, Custom) |
| Geography | `/countries`, `/countries/{iso2}/areas`, `/localities` | PostGIS (`COD-AB` / `geoBoundaries` / `OSM`) |
| Routing & Optimization | `/directions`, `/navigation`, `/eta`, `/matrix`, `/optimize`, `/nearest`, `/isochrone`, `/map-matching` | OSRM or Valhalla |
| Maps, Satellite & Offline | `/maps/styles` (`light`, `dark`, `satellite`, `hybrid`), `/maps/static` (`svg`/`png`/`webp`), `/tiles/basemap/{z}/{x}/{y}.pbf`, `/tiles/satellite/{z}/{x}/{y}`, `/tiles/admin/{z}/{x}/{y}.pbf`, `/offline/packs` | Planetiler / Protomaps + sharp + PostGIS |
| Elevation & Street View | `/elevation`, `/elevation/profile`, `/street-view/nearby`, `/street-view/images/{provider}/{id}` | Terrarium DEM / Open-Meteo + Panoramax / Mapillary |
| Geofencing & Fleet Tracking | `/geofences*`, `/geofences/check`, `/geofences/events`, `/tracking/positions`, `/tracking/assets*`, `/tracking/stream` (SSE) | PostGIS + RxJS SSE + HMAC Webhooks |
| Public Transit | `/transit/stops`, `/transit/routes`, `/transit/plan` | GTFS in PostGIS |
| Operations, Admin API & DX | `/health`, `/metrics` (Prometheus), `/v1/docs` (Swagger), `/admin/geo/*`, `/admin/console/*` | NestJS |

Interactive OpenAPI / Swagger docs live at `/v1/docs`. This repository is strictly backend-only; any web console or admin UI is designed to run as a separate frontend project consuming `/v1/*` and `/v1/admin/*`.

## Quick start (one command)

```bash
git clone https://github.com/openafricamaps/openafricamaps.git
cd openafricamaps
./scripts/install.sh ml sn
```

Or manually with Docker Compose:

```bash
cp .env.example .env            # set OAM_ADMIN_TOKEN, POSTGRES_PASSWORD
docker compose up -d
docker compose exec worker oam doctor
docker compose exec worker oam add ml
docker compose exec worker oam import ml --wait
```

`oam import` downloads the country extract from
[Geofabrik](https://download.geofabrik.de/africa.html), loads boundaries
(OCHA COD-AB), neighbourhoods, named streets and places, then rebuilds routing
for every profile and the basemap. OSRM and the API pick up the new data on
their own.

Two basemap providers are supported via `OAM_BASEMAP_PROVIDER`:

- **`oam` (default)**: built locally from your OSM extracts with
  [Planetiler](https://github.com/onthegomap/planetiler) (OpenMapTiles schema,
  styles `light` and `dark`). Total independence from external tile hosts; the
  first build downloads Planetiler's world-wide inputs (~1.5 GB) into
  `data/sources`, once.
- **`protomaps`**: cuts the bounding box of your imported countries (zoom 0 to
  15) from [Protomaps](https://protomaps.com)' daily world PMTiles build using
  `pmtiles extract` (v4 schema, styles `light`, `dark`, `white`, `grayscale`,
  `black`), with our COD-AB boundaries overlaid. Lighter on small servers and
  faster to bring up; Protomaps is only contacted when building or updating. If
  a Protomaps cut fails, the basemap currently in service is kept (or an `oam`
  build runs if none exists yet).

### Showing a map

```html
<link href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" rel="stylesheet" />
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
<div id="map" style="height: 400px"></div>
<script>
  new maplibregl.Map({
    container: 'map',
    style: 'http://localhost:3000/v1/maps/styles/light?lang=fr',
    center: [-8.0, 12.64],
    zoom: 12,
  });
</script>
```

Because `oam` and `protomaps` use different tile schemas, styles are not
interchangeable: discover the styles available for the basemap currently in
service via `GET /v1/maps/styles`.

### The `oam` command

| Command | What it does |
| :--- | :--- |
| `oam countries` | The 54 African countries and which are installed |
| `oam add sn gm` | Install countries (Senegal and The Gambia share one extract) |
| `oam import <code> [--wait]` | Import or re-import a country |
| `oam update [code] [--force]` | Re-import countries whose OSM extract changed |
| `oam routing` | Rebuild routing for all imported countries (`continent` or `regional` shards) |
| `oam tiles` | Rebuild the basemap for all imported countries |
| `oam offline-pack <id> --bbox w,s,e,n` | Extract a downloadable offline PMTiles pack |
| `oam import-overture <code> --file <p>` | Import Overture Maps Places GeoJSON/GeoJSONSeq |
| `oam import-gtfs <code> <zip>` | Import a GTFS transit schedule archive |
| `oam schedule <code> daily` | Update schedule of one country |
| `oam enable` / `oam disable <code>` | Show or hide a country in the API |
| `oam status`, `oam jobs`, `oam job <id>` | Follow what runs |
| `oam doctor` | Check database, tools, disk, memory and network |

### Keeping data up to date

The worker checks each imported country on its schedule and re-imports it
only when Geofabrik has published a newer extract (Geofabrik rebuilds them
daily):

- `OAM_UPDATE_SCHEDULE`: `manual`, `daily`, `weekly` (default), `monthly`
  or a cron expression such as `0 3 * * 1`;
- `OAM_UPDATE_WINDOW`: hours when checks may run, e.g. `02:00-05:00`;
- per country: `oam schedule <code> <schedule>`.

Each re-import replaces the country's data in place and queues a routing and
basemap rebuild. Routing switches to the new data with a few seconds of
downtime; the basemap switches without any.

### Development without containers for the API

```bash
docker compose up -d postgres redis
pnpm install
pnpm prisma migrate deploy && pnpm seed
pnpm start:dev                  # API, imports run in-process
pnpm oam import ml --wait       # tools run in Docker containers (OAM_TOOLS=docker)
```

In this mode, build the osmium image once:
`docker build -f docker/osmium.Dockerfile -t openafricamaps-osmium .`
The other tools (osm2pgsql, OSRM, Planetiler, pmtiles) are pulled as public images.

## Configuration

Everything is configured through environment variables; see
[`.env.example`](.env.example). The main ones:

| Variable | Purpose |
| :--- | :--- |
| `OAM_API_KEYS` | Comma-separated API keys. Empty = open API, rate-limited per IP. |
| `OAM_RATE_LIMIT_PER_MINUTE` | Requests per minute per key (or IP). |
| `OAM_ADMIN_TOKEN` | Enables the admin API. |
| `CORS_ORIGIN` | Restricts browser origins. Empty = any. |
| `OAM_UPDATE_SCHEDULE`, `OAM_UPDATE_WINDOW` | When OSM updates are checked. |
| `OAM_PROFILES` | Routing profiles to build (car, moto, tricycle, truck). |
| `OAM_PUBLIC_URL` | Public URL used in style and tile links (behind a proxy). |
| `OAM_BASEMAP_PROVIDER` | Basemap provider: `oam` (Planetiler, default) or `protomaps`. |
| `OAM_PLANETILER_MEMORY` | Java heap of the `oam` basemap build (default 2g). |

## Documentation

- [Complete Project Wiki (in French)](docs/wiki/README.md)
- [Error Codes Reference](docs/errors.md)
- [Migrating from Google Maps & Mapbox](docs/migration-from-google-mapbox.md)
- [Production Deployment, TLS & CDN Caching](docs/deployment-cdn.md)
- [Official TypeScript SDK (`@openafricamaps/sdk`)](packages/sdk/README.md)

## Data and licences

- Code: [Apache License 2.0](LICENSE).
- Map data: © OpenStreetMap contributors, under the
  [Open Database License](https://opendatacommons.org/licenses/odbl/). Any
  service built with OpenAfricaMaps must display this attribution; the API
  includes it in its responses and map styles. See [NOTICE](NOTICE).

Map corrections belong in OpenStreetMap itself: edit there, and your
installation picks the change up at its next update.

---

## En français

OpenAfricaMaps est une infrastructure géospatiale libre, à héberger soi-même,
construite sur OpenStreetMap. À partir d'un code pays, elle importe les
données OSM et sert :

- le géocodage et le géocodage inverse jusqu'au quartier ;
- la recherche de lieux ;
- les itinéraires voiture, moto, tricycle et camion ;
- les matrices de distances ;
- les cartes vectorielles.

**État : v0.3 — plateforme backend & API cartographique complète (headless).** Couvre les 54 pays africains : géocodage multilingue & Plus Codes, 6 profils de routage (`car`, `moto`, `tricycle`, `truck`, `foot`, `bicycle`) sur OSRM + Valhalla optionnel, cartes vectorielles & satellite/hybride, cartes statiques **SVG / PNG / WebP (`1x`/`2x`)**, API d'élévation & profils de dénivelé, imagerie de rue Panoramax/Mapillary, géofencing PostGIS + webhooks HMAC & tracking flotte SSE, transport collectif GTFS, documentation OpenAPI (`/v1/docs`) et API d'administration (`/v1/admin/geo/*`, `/v1/admin/console/*`) prête pour un projet frontend séparé. L'architecture reste évolutive et durcissable pour vos déploiements.

Installation : `docker compose up -d`, puis `docker compose exec worker oam add ml`
et `docker compose exec worker oam import ml`. La fréquence de mise à jour se
règle avec `OAM_UPDATE_SCHEDULE` (`manual`, `daily`, `weekly`, `monthly` ou une
expression cron) et, pays par pays, avec `oam schedule`.

Le démarrage rapide et la configuration sont décrits plus haut. Les
corrections de carte se font directement dans OpenStreetMap : chaque
installation les récupère à sa prochaine mise à jour.

- [Wiki complet du projet (architecture, API, pipeline, SDK, déploiement)](docs/wiki/README.md)
