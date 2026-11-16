# OpenAfricaMaps

**Mapping Africa. Empowering developers.**

OpenAfricaMaps is a self-hosted geospatial stack built on
[OpenStreetMap](https://www.openstreetmap.org). From a country code, it
imports OSM data and serves geocoding, reverse geocoding down to the
neighbourhood, place search, routing for car, motorbike, tricycle and truck,
distance matrices and vector maps.

> **Status: early development (v0.1).** The codebase is being extracted from a
> production navigation backend. Geocoding, places, the import pipeline,
> routing, the basemap and scheduled OSM updates are in place; installation
> is being hardened. See [the roadmap](#roadmap).

[Français plus bas](#en-français)

## Why

Building a location-based app in Africa usually means paying for a commercial
maps API (often with an international credit card) or spending weeks wiring
Nominatim, OSRM and a tile server together. OpenAfricaMaps packages that work
with what African cities need:

- **Motorbike and tricycle routing**: the vehicles that actually deliver.
- **Neighbourhood-level reverse geocoding**: where streets have no names or
  numbers, "Hamdallaye, Bamako" is the useful answer.
- **Runs on a small server**: one country fits on a modest VPS.
- **No third-party calls at runtime**: tiles, fonts and data are served by
  your own instance.

## What it serves

| Area | Endpoints (under `/v1`) | Engine |
| :--- | :--- | :--- |
| Geocoding | `/geocode`, `/geocode/reverse`, `/geocode/autocomplete`, `/search` | PostGIS |
| Places | `/places`, `/places/{id}`, `/places/categories` | PostGIS |
| Geography | `/countries`, `/countries/{iso2}/areas`, `/localities` | PostGIS |
| Routing | `/directions`, `/eta`, `/matrix`, `/isochrone`, `/map-matching`, `/navigation` | OSRM |
| Maps | `/maps/styles`, `/maps/styles/{id}`, `/maps/metadata`, `/tiles/basemap/{z}/{x}/{y}.pbf`, `/tiles/admin/{z}/{x}/{y}.pbf` | Planetiler or Protomaps (PMTiles) + PostGIS |
| Admin | `/admin/geo/*` (bearer `OAM_ADMIN_TOKEN`) | import jobs |

Interactive documentation is served at `/v1/docs`.

## Quick start

Requirements: Docker with Compose, and about 8 GB of RAM for a medium-sized
country (routing extraction is the hungriest step).

```bash
git clone https://github.com/openafricamaps/openafricamaps.git
cd openafricamaps
cp .env.example .env            # set OAM_ADMIN_TOKEN, POSTGRES_PASSWORD
docker compose up -d
docker compose exec worker oam doctor
docker compose exec worker oam add ml
docker compose exec worker oam import ml
docker compose exec worker oam status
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
| `oam routing` | Rebuild routing for all imported countries |
| `oam tiles` | Rebuild the basemap for all imported countries |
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

## Roadmap

1. ~~Remove application-specific features (editor, accounts, billing)~~
2. ~~New database schema, single migration~~
3. ~~Import worker and `oam` CLI, scheduled OSM updates, OSRM built from the
   extracts~~
4. ~~Basemap with two providers: Planetiler (`oam`, default) and Protomaps
   (`protomaps`), self-hosted fonts and sprites~~
5. One-command installation, prebuilt images
6. Tested on three countries of different sizes
7. JavaScript SDK, documentation site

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

**État : v0.1 en développement.** Le géocodage, les lieux, l'import, le
routage, le fond de carte (deux fournisseurs au choix via `OAM_BASEMAP_PROVIDER` :
`oam` par défaut avec Planetiler et nos styles `light`/`dark`, ou `protomaps`
avec leurs 5 styles et repli automatique) et les mises à jour OSM planifiées
sont en place. L'installation reste à durcir (voir la feuille de route ci-dessus).

Installation : `docker compose up -d`, puis `docker compose exec worker oam add ml`
et `docker compose exec worker oam import ml`. La fréquence de mise à jour se
règle avec `OAM_UPDATE_SCHEDULE` (`manual`, `daily`, `weekly`, `monthly` ou une
expression cron) et, pays par pays, avec `oam schedule`.

Le démarrage rapide et la configuration sont décrits plus haut. Les
corrections de carte se font directement dans OpenStreetMap : chaque
installation les récupère à sa prochaine mise à jour.
