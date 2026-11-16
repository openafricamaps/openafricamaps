# OpenAfricaMaps

**Mapping Africa. Empowering developers.**

OpenAfricaMaps is a self-hosted geospatial stack built on
[OpenStreetMap](https://www.openstreetmap.org). From a country code, it
imports OSM data and serves geocoding, reverse geocoding down to the
neighbourhood, place search, routing for car, motorbike, tricycle and truck,
distance matrices and vector maps.

> **Status: early development (v0.1).** The codebase is being extracted from a
> production navigation backend. Geocoding, places and the import pipeline
> work; automated routing builds and the basemap are in progress. See
> [the roadmap](#roadmap).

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
- **No third-party calls at runtime**: fonts, sprites and data are served by
  your own instance.

## What it serves

| Area | Endpoints (under `/v1`) | Engine |
| :--- | :--- | :--- |
| Geocoding | `/geocode`, `/geocode/reverse`, `/geocode/autocomplete`, `/search` | PostGIS |
| Places | `/places`, `/places/{id}`, `/places/categories` | PostGIS |
| Geography | `/countries`, `/countries/{iso2}/areas`, `/localities` | PostGIS |
| Routing | `/directions`, `/eta`, `/matrix`, `/isochrone`, `/map-matching`, `/navigation` | OSRM |
| Maps | `/maps/styles`, `/maps/metadata` | Martin + MapLibre |
| Admin | `/admin/geo/*` (bearer `OAM_ADMIN_TOKEN`) | import jobs |

Interactive documentation is served at `/v1/docs`.

## Quick start

Requirements: Docker, Node.js 22 and pnpm 11, about 8 GB of RAM for a
medium-sized country.

```bash
git clone https://github.com/openafricamaps/openafricamaps.git
cd openafricamaps
cp .env.example .env
docker compose up -d postgres redis martin
pnpm install
pnpm prisma migrate deploy
pnpm seed
pnpm start:dev
```

Then import a country through the admin API (set `OAM_ADMIN_TOKEN` in `.env`
first):

```bash
curl -X POST http://localhost:3000/v1/admin/geo/countries \
  -H "Authorization: Bearer $OAM_ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"code":"ML","name":"Mali","osmRegion":"mali"}'
curl -X POST http://localhost:3000/v1/admin/geo/countries/ML/import \
  -H "Authorization: Bearer $OAM_ADMIN_TOKEN" -H "Content-Type: application/json" -d '{}'
```

The import downloads the country extract from
[Geofabrik](https://download.geofabrik.de/africa.html), loads it with
osm2pgsql and fills boundaries, neighbourhoods, streets and places. Follow it
with `GET /v1/admin/geo/jobs/{id}`.

## Configuration

Everything is configured through environment variables; see
[`.env.example`](.env.example). The main ones:

| Variable | Purpose |
| :--- | :--- |
| `OAM_API_KEYS` | Comma-separated API keys. Empty = open API, rate-limited per IP. |
| `OAM_RATE_LIMIT_PER_MINUTE` | Requests per minute per key (or IP). |
| `OAM_ADMIN_TOKEN` | Enables the admin API. |
| `CORS_ORIGIN` | Restricts browser origins. Empty = any. |

## Roadmap

1. ~~Remove application-specific features (editor, accounts, billing)~~
2. ~~New database schema, single migration~~
3. Import worker and CLI (`oam import ml`), configurable update schedule
   (`manual`, `daily`, `weekly`, `monthly`), OSRM built from the extract
4. Basemap with Planetiler (PMTiles, OpenMapTiles schema), light and dark styles
5. One-command installation, prebuilt images
6. Catalogue of the 54 African countries, tested on three of them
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

**État : v0.1 en développement.** Le géocodage, les lieux et l'import
fonctionnent. La construction automatique du routage et le fond de carte sont
en cours (voir la feuille de route ci-dessus).

Le démarrage rapide et la configuration sont décrits plus haut. Les
corrections de carte se font directement dans OpenStreetMap : chaque
installation les récupère à sa prochaine mise à jour.
