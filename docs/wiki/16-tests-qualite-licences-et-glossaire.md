[Accueil](./README.md) › [15. Déploiement Docker, Observabilité & CI/CD](./15-deploiement-docker-observabilite-et-ci.md) › **16. Tests, Qualité, Licences & Glossaire**

# 16. Tests, Qualité, Licences & Glossaire

> **Résumé rapide :** La qualité du dépôt est verrouillée par **40 suites de tests unitaires Jest** (`*.spec.ts`, **282 tests**), une **suite de contrat E2E HTTP sans base de données** ([test/public-api.e2e-spec.ts](../../test/public-api.e2e-spec.ts), **5 tests**), la compilation TypeScript du backend/worker (`dist/` + `dist-ops/`), du SDK et de la Console Web Next.js 16 ([`apps/console/`](../../apps/console)), ainsi qu'ESLint/Prettier. Ce chapitre réunit également la matrice des licences, la gouvernance sécurité/communauté, la **cartographie complète de l'arborescence** (Annexe A) et le **glossaire technique A–Z** (Annexe B).

---

## 1. Suite de Tests Unitaires (40 Suites `*.spec.ts`, 282 Tests)

Toutes les suites unitaires sont exécutées via `pnpm test` (`jest`) et couvrent l'ensemble des modules métier sans nécessiter d'instance PostGIS ou OSRM active.

| Domaine architectural | Fichiers de test (`*.spec.ts`) | Ce qui est vérifié |
|---|---|---|
| **Bootstrap, Redis & Observabilité** (`3`) | [src/bootstrap/cors.spec.ts](../../src/bootstrap/cors.spec.ts), [src/observability/metrics.service.spec.ts](../../src/observability/metrics.service.spec.ts), [src/redis/redis.service.spec.ts](../../src/redis/redis.service.spec.ts) | Origines CORS (`DELETE`, `X-API-Key`, `X-Admin-Token`), histogrammes Prometheus + plafond de 200 routes, client Redis résilient |
| **API Publique : Garde, Erreurs & Quotas** (`4`) | [src/public-api/controllers/root-resources.spec.ts](../../src/public-api/controllers/root-resources.spec.ts), [src/public-api/filters/public-exception.filter.spec.ts](../../src/public-api/filters/public-exception.filter.spec.ts), [src/public-api/guards/api-key.guard.spec.ts](../../src/public-api/guards/api-key.guard.spec.ts), [src/public-api/rate-limit.service.spec.ts](../../src/public-api/rate-limit.service.spec.ts) | `/v1` & `/v1/capabilities`, formatage des 17 codes d'erreur, clés env/JSON/DB + 10 scopes, coûts pondérés |
| **Géocodage, Localités & Plus Codes** (`3`) | [src/public-api/geocoding/geo-search.service.spec.ts](../../src/public-api/geocoding/geo-search.service.spec.ts), [src/public-api/geocoding/local/local-query.spec.ts](../../src/public-api/geocoding/local/local-query.spec.ts), [src/public-api/geocoding/plus-code.spec.ts](../../src/public-api/geocoding/plus-code.spec.ts) | Stratégie double source, normalisation multilingue & `matchedSubstrings`, encodage/décodage OLC pur |
| **Lieux / POI & Géométrie** (`3`) | [src/public-api/places/opening-hours.spec.ts](../../src/public-api/places/opening-hours.spec.ts), [src/sync/geometry-wkt.spec.ts](../../src/sync/geometry-wkt.spec.ts), [src/sync/place-classification.spec.ts](../../src/sync/place-classification.spec.ts) | Parseur OSM `opening_hours` (`isOpenNow`), conversion WKT, classificateur à 5 règles (18 catégories) |
| **Routage OSRM & Valhalla** (`6`) | [src/public-api/routing/instructions.spec.ts](../../src/public-api/routing/instructions.spec.ts), [src/public-api/routing/isochrone.spec.ts](../../src/public-api/routing/isochrone.spec.ts), [src/public-api/routing/osrm.provider.spec.ts](../../src/public-api/routing/osrm.provider.spec.ts), [src/public-api/routing/osrm/osrm.config.spec.ts](../../src/public-api/routing/osrm/osrm.config.spec.ts), [src/public-api/routing/route-shape.spec.ts](../../src/public-api/routing/route-shape.spec.ts), [src/public-api/routing/valhalla/valhalla.provider.spec.ts](../../src/public-api/routing/valhalla/valhalla.provider.spec.ts) | Instructions vocales en 5 langues, isochrones radiales 16×6, non-repli sécurité piéton/vélo, rognage géométrique, adaptateurs OSRM & Valhalla |
| **Cartes, Styles, PNG/WebP, DEM & Vue Rue** (`5`) | [src/public-api/maps/basemap-style.spec.ts](../../src/public-api/maps/basemap-style.spec.ts), [src/public-api/maps/maps.service.spec.ts](../../src/public-api/maps/maps.service.spec.ts), [src/public-api/maps/static-map.spec.ts](../../src/public-api/maps/static-map.spec.ts), [src/public-api/elevation/elevation.spec.ts](../../src/public-api/elevation/elevation.spec.ts), [src/public-api/street-view/street-view.spec.ts](../../src/public-api/street-view/street-view.spec.ts) | Styles MapLibre (`light`, `dark`, `satellite`, `hybrid`), décodeur MVT zéro dépendance, rendu SVG/PNG/WebP `scale=2`, décodage RGB Terrarium & profil, Panoramax/Mapillary |
| **Géofencing, Tracking & Console API** (`2`) | [src/tracking/tracking.spec.ts](../../src/tracking/tracking.spec.ts), [src/console/api-keys.service.spec.ts](../../src/console/api-keys.service.spec.ts) | Géométries `Polygon`/`MultiPolygon`, anti-SSRF webhooks, HMAC-SHA256, transitions `ENTER`/`EXIT`/`DWELL`, cycle de vie clés PostgreSQL & facturation |
| **Transport Public GTFS** (`1`) | [src/transit/gtfs.spec.ts](../../src/transit/gtfs.spec.ts) | Parseur ZIP + CSV RFC-4180 (horaires `>=24:00:00`), planification directe et à 1 correspondance |
| **Pipeline `geo-ops`, Outils & CLI** (`12`) | [src/geo-ops/boundaries/boundaries-cascade.spec.ts](../../src/geo-ops/boundaries/boundaries-cascade.spec.ts), [src/geo-ops/catalog/africa-countries.spec.ts](../../src/geo-ops/catalog/africa-countries.spec.ts), [src/geo-ops/engines/overture-places.spec.ts](../../src/geo-ops/engines/overture-places.spec.ts), [src/geo-ops/geo-ops-catalog.spec.ts](../../src/geo-ops/geo-ops-catalog.spec.ts), [src/geo-ops/pipeline/protomaps-extract.spec.ts](../../src/geo-ops/pipeline/protomaps-extract.spec.ts), [src/geo-ops/pipeline/tiles.pipeline.spec.ts](../../src/geo-ops/pipeline/tiles.pipeline.spec.ts), [src/geo-ops/pois/poi-feature.spec.ts](../../src/geo-ops/pois/poi-feature.spec.ts), [src/geo-ops/schedule/update-schedule.spec.ts](../../src/geo-ops/schedule/update-schedule.spec.ts), [src/tools/basemap-meta.spec.ts](../../src/tools/basemap-meta.spec.ts), [src/tools/tool-runner.spec.ts](../../src/tools/tool-runner.spec.ts), [src/tools/versioned-dir.spec.ts](../../src/tools/versioned-dir.spec.ts), [src/cli/oam.spec.ts](../../src/cli/oam.spec.ts) | Cascade COD-AB → geoBoundaries → OSM, 54 pays africains, déduplication Overture 50 m / 0,6, sélection des 18 datasets, extract Protomaps, basemap `meta.json`, planificateur, `ToolRunner`, dossiers versionnés atomiques, parseur CLI `oam` |
| **SDK Officiel** (`1`) | [src/sdk/sdk.spec.ts](../../src/sdk/sdk.spec.ts) | `OamClient` (47 méthodes), retries `429`/`503`, `GoogleMapsAdapter`, `MapboxAdapter`, helpers |

---

## 2. Tests de Contrat E2E ([test/public-api.e2e-spec.ts](../../test/public-api.e2e-spec.ts))

Exécutée via `pnpm test:e2e` avec la configuration [test/jest-e2e.json](../../test/jest-e2e.json), cette suite monte l'application NestJS complète (pipes de validation, filtres d'exceptions, intercepteur d'enveloppe, gardes d'authentification et contrôleurs `/v1`) avec des services de données simulés afin de vérifier de bout en bout, **sans Postgres ni Redis requis** :
- le format exact des enveloppes `{ data, meta }` et des erreurs `{ error: { code, message, field?, requestId } }`,
- la validation stricte des coordonnées (`lat,lng`), des `bbox` (`w,s,e,n`) et des bornes de pagination,
- l'application des gardes (`ApiKeyGuard`, `AdminTokenGuard`) et la sérialisation HTTP des routes publiques.

---

## 3. Qualité du Code, Build & Conventions

| Fichier | Rôle technique |
|---|---|
| [package.json](../../package.json) | Scripts `pnpm lint`, `pnpm test`, `pnpm test:e2e`, `pnpm build` (API/Worker), `pnpm build:ops` (`prisma/seed.ts` + scripts ops), `pnpm build:sdk` |
| [tsconfig.json](../../tsconfig.json) & [tsconfig.build.json](../../tsconfig.build.json) | Configuration TypeScript stricte de l'API et du worker |
| [tsconfig.ops.json](../../tsconfig.ops.json) | Compilation dédiée vers `dist-ops/` pour exécuter `seed.js` en conteneur léger |
| [nest-cli.json](../../nest-cli.json) | Configuration du compilateur NestJS |
| [eslint.config.mjs](../../eslint.config.mjs) | Règles ESLint TypeScript du dépôt |
| [.prettierrc](../../.prettierrc) | Style unifié : `singleQuote: true`, `trailingComma: "all"` |
| [.gitattributes](../../.gitattributes) | Force `eol=lf` pour les scripts shell (`*.sh`, `docker/bin/*`) et déclare `*.png` / `*.pbf` en binaire |
| [.gitignore](../../.gitignore) | Ignore `/dist`, `/dist-ops`, `/node_modules`, `.env*` (sauf `.env.example`), `/data/`, `.osm-cache/`, `dump.rdb`, `docs/internal/` |

---

## 4. Matrice Juridique, Licences & Attributions

Conformément à [LICENSE](../../LICENSE) et [NOTICE](../../NOTICE), OpenAfricaMaps distingue clairement la licence du code source et celles des données cartographiques ou ressources graphiques embarquées :

| Actif / Jeu de données | Licence applicable | Attribution / Emplacement |
|---|---|---|
| **Code source API, Worker, CLI & SDK** | **Apache License 2.0** | [LICENSE](../../LICENSE), [package.json](../../package.json), [packages/sdk/package.json](../../packages/sdk/package.json) |
| **OpenStreetMap** (routes, POI, localités) | **ODbL-1.0** | `© OpenStreetMap contributors` ([NOTICE](../../NOTICE), `meta.attribution` via `EnvelopeInterceptor`) |
| **OCHA COD-AB** (limites admin.) | **CC-BY-IGO** | [NOTICE](../../NOTICE) + `meta.attribution` sur `/areas` & `/countries` |
| **geoBoundaries** (limites admin.) | **CC-BY-4.0** | [NOTICE](../../NOTICE) |
| **Open Location Code (Plus Codes)** | **Apache-2.0** | Implémentation pure dans [plus-code.ts](../../src/public-api/geocoding/plus-code.ts) |
| **Polices Noto Sans (`.pbf`)** | **SIL OFL 1.1** | [assets/maps/fonts/OFL.txt](../../assets/maps/fonts/OFL.txt) |
| **Schémas / Styles / Sprites / Dépendances tiers** | **MIT / BSD-3 / CC0** | Selon chaque composant documenté dans [NOTICE](../../NOTICE) et [assets/maps/README.md](../../assets/maps/README.md) |

---

## 5. Sécurité & Gouvernance Communautaire

- **Politique de sécurité ([SECURITY.md](../../SECURITY.md))** :
  - Toute faille (contournement de clé, *path traversal*, injection SQL, vulnérabilité de dépendance) doit être signalée en privé à **`security@openafricamaps.org`** (accusé de réception visé sous **48 h**) sans ouvrir d'issue publique.
  - Rappelle la checklist de durcissement : `OAM_ADMIN_TOKEN`, `POSTGRES_PASSWORD`, `OAM_API_KEYS`, séparation `OAM_PUBLIC_KEYS` + `OAM_KEY_ALLOWED_ORIGINS`, `OAM_METRICS_TOKEN`, `OAM_PLAYGROUND_ENABLED=false`.
- **Code de conduite ([CODE_OF_CONDUCT.md](../../CODE_OF_CONDUCT.md))** : Contributor Covenant ; signalements à **`conduct@openafricamaps.org`**.
- **Guide de contribution ([CONTRIBUTING.md](../../CONTRIBUTING.md))** et modèles d'issues GitHub :
  - [bug_report.md](../../.github/ISSUE_TEMPLATE/bug_report.md) (`[bug] `) : endpoint/CLI, payload, code HTTP, basemap provider (`oam` / `protomaps`), moteur (`osrm` / `valhalla`).
  - [country_issue.md](../../.github/ISSUE_TEMPLATE/country_issue.md) (`[country] `) : code ISO2, source concernée (Geofabrik, cascade COD-AB/geoBoundaries/OSM, Voronoï, sens de conduite, GTFS).

---

## Annexe A : Cartographie Complète du Dépôt

Arborescence complète des répertoires du projet vérifiée sur disque :

| Chemin | Rôle dans le système | Contenu principal |
|---|---|---|
| `/` (racine) | Manifestes & configuration projet | `package.json`, `pnpm-workspace.yaml`, `prisma.config.ts`, `tsconfig*.json`, `eslint.config.mjs`, `nest-cli.json`, `Dockerfile`, `docker-compose*.yml`, `.env.example`, `LICENSE`, `NOTICE`, `README.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` |
| `.github/` | Automatisation CI/CD & issues | `workflows/ci.yml`, `workflows/release.yml`, `ISSUE_TEMPLATE/{bug_report.md,country_issue.md}` |
| `apps/console/` | Console Web & Portail Développeur | Next.js 16 App Router, React 19, Tailwind v4, MapLibre GL, Recharts 3, TanStack Table (`/` à `/explorer`) |
| `assets/` | Ressources statiques servies par l'API | `playground/index.html`, `maps/fonts/` (Noto Sans Italic/Medium/Regular `.pbf` + `OFL.txt`), `maps/sprites/{oam,protomaps}/`, `maps/README.md` |
| `brand/` | Kit d'identité de marque | `BRAND.md`, `DESIGN.md`, `decisions.md`, `tokens.json`, `logos/{svg,png,webp,avif,pdf}/`, `web/`, `ios/`, `android/`, `stores/`, `social/`, `mises-en-situation/`, `charte/` |
| `docker/` | Recettes conteneurs & profils OSRM | `worker.Dockerfile`, `osmium.Dockerfile`, `console.Dockerfile`, `Caddyfile`, `bin/{oam,planetiler}`, `osrm/{car,moto,tricycle,truck,foot,bicycle}.lua`, `osrm/serve.sh` |
| `docs/` | Documentation officielle & Wiki | `errors.md`, `migration-from-google-mapbox.md`, `deployment-cdn.md`, **`wiki/`** (`README.md`, `_Sidebar.md`, `01`–`18`) |
| `packages/sdk/` | SDK TypeScript officiel | `package.json`, `tsconfig.json`, `README.md`, `src/{client,errors,index,maplibre,types,widgets}.ts`, `src/adapters/{google-maps,mapbox}.ts` |
| `prisma/` | Schéma PostGIS & amorçage SQL | `schema.prisma`, `seed.ts`, `migrations/{0001_init,0002_p1_p2_features,0003_v2_geofencing_console}/` |
| `scripts/` | Automatisation installation hôte | `install.sh` |
| `src/app-modules/` & `src/bootstrap/` | Câblage NestJS & démarrage HTTP | `domain.modules.ts`, `infrastructure.modules.ts`, `cors.ts`, `http-config.ts`, `swagger.ts` (`main.ts`, `worker.ts`, `app.module.ts`, `worker.module.ts`) |
| `src/cli/` | Interface ligne de commande `oam` | `oam.ts`, `doctor.ts` (+ `oam.spec.ts`) |
| `src/common/` | Transverse HTTP & sécurité | `cache-keys.ts`, `decorators/`, `dto/`, `filters/all-exceptions.filter.ts`, `guards/admin-token.guard.ts`, `middleware/request-id.middleware.ts`, `utils/`, `validators/` |
| `src/console/` | Backend Console Web & Clés | `api-keys.service.ts`, `console-overview.service.ts`, `console.controller.ts`, `console.module.ts` |
| `src/geo-ops/` | Pipelines d'import, catalogue & jobs | `catalog/` (54 pays, 18 datasets), `boundaries/` (COD-AB/geoBoundaries/OSM), `engines/` (`osm2pgsql`, `overture-places`, `pbf-places`, `places/`), `jobs/` (`SKIP LOCKED`), `offline/`, `pipeline/`, `places/` (`custom-places`), `pois/`, `routing/`, `schedule/`, `controllers/` |
| `src/health/` & `src/observability/` | Exploitation & télémétrie | `health.controller.ts`, `metrics.{controller,interceptor,service}.ts`, `json-logger.service.ts` |
| `src/prisma/` & `src/redis/` | Accès bases & cache résilient | `pg-pool.factory.ts`, `prisma.service.ts`, `redis-{atomic,client,connection,geo,key-scan,service}.ts` |
| `src/public-api/` | Cœur des endpoints publics `/v1` | `controllers/` (`elevation`, `geo/`, `geocode/`, `routing/`, `directions`, `isochrone`, `maps`, `offline`, `places`, `root`, `search`, `street-view`, `tiles`, `tracking/`, `transit`), `elevation/`, `geo/`, `geocoding/` (+ `local/` + `plus-code`), `maps/`, `offline/`, `places/`, `routing/` (`osrm/`, `valhalla/`), `street-view/`, `serializers/`, `filters/`, `guards/`, `interceptors/`, `rate-limit.service.ts` |
| `src/sync/` | Extraction bas niveau Osmium & classification | `geometry-wkt.ts`, `osm-name.ts`, `sync-db.ts`, `pbf/`, `places/` (règles multilingues & batches 500) |
| `src/tools/` | Gestionnaires binaires & disques atomiques | `basemap-meta.ts`, `data-dir.ts` (incl. `elevation`), `tool-runner.ts`, `versioned-dir.ts` |
| `src/tracking/` | Géofencing & suivi flotte | `geofence.geometry.ts`, `geofence.service.ts`, `tracking.service.ts`, `webhook-dispatcher.service.ts`, `tracking.module.ts` |
| `src/transit/` | Transport public GTFS | `gtfs.parser.ts`, `gtfs.importer.ts`, `transit.service.ts`, `transit.module.ts` |
| `test/` | Contrats E2E Jest | `jest-e2e.json`, `public-api.e2e-spec.ts` |

---

## Annexe B : Glossaire Technique A–Z

| Terme | Définition dans le contexte d'OpenAfricaMaps |
|---|---|
| **`admin_area_label_points` / `admin_area_tiles`** | Fonctions PL/pgSQL générant dynamiquement les points d'étiquetage et tuiles vectorielles MVT des limites administratives depuis PostGIS ([04. Modèle PostGIS](./04-modele-de-donnees-postgis.md)). |
| **`AdminTokenGuard`** | Garde protégeant `/v1/admin/geo/*` via `X-Admin-Token` ou `Authorization: Bearer` comparé à `OAM_ADMIN_TOKEN` en temps constant. |
| **`ApiKeyGuard`** | Garde des endpoints publics validant `OAM_API_KEYS`, `OAM_PUBLIC_KEYS` et `OAM_API_KEYS_FILE` (rechargé toutes les 15 s) avec vérification d'origine et de scope. |
| **`BasemapReader`** | Service API lisant les archives `.pmtiles` du basemap actif avec *hot-swap* de version et fermeture différée de l'ancien descripteur (30 s). |
| **BBox (`w,s,e,n`)** | Boîte englobante exprimée en longitude Ouest, latitude Sud, longitude Est, latitude Nord. |
| **Caddy** | Proxy inverse TLS/HTTP3 de production servant `/v1/tiles/*` avec `Cache-Control` public et compressions `zstd`/`gzip` ([docker/Caddyfile](../../docker/Caddyfile)). |
| **Cascade `COD-AB → geoBoundaries → OSM`** | Ordre de priorité pour importer les frontières officielles d'un pays : humanitaire OCHA d'abord, puis geoBoundaries, puis relations OSM. |
| **COD-AB** | *Common Operational Datasets — Administrative Boundaries* publiés par UN OCHA (licence `CC-BY-IGO`). |
| **Curseur (Pagination)** | Jeton opaque (`cursor`) utilisé sur les listes `/places` et `/areas` pour paginer sans décalage `OFFSET` coûteux. |
| **`DATA_DIR`** | Répertoire racine persistant (`./data` par défaut) contenant `extracts/`, `osrm/`, `tiles/`, `elevation/`, `offline/` et `sources/`. |
| **Déduplication Overture (`50 m` / `0,6`)** | Règle d'ingestion écartant un POI Overture Maps s'il existe déjà un POI OSM à moins de 50 mètres avec une similarité nominale ≥ 0,6. |
| **DEM / Terrarium RGB** | *Digital Elevation Model* encodant l'altitude sur 24 bits RGB (`(R*256 + G + B/256) - 32768`), décodé et interpolé par `ElevationService` pour `/v1/elevation`. |
| **Enveloppe `{ data, meta }`** | Format uniforme de toute réponse JSON réussie sur `/v1/*`, injecté par `EnvelopeInterceptor`. |
| **ETag / `304 Not Modified`** | Validation de cache HTTP sur les tuiles vectorielles, tuiles satellite, cartes statiques et styles. |
| **Géofence (`ENTER`/`EXIT`/`DWELL`)** | Polygone PostGIS (`geofences`) déclenchant un événement et un webhook HMAC anti-SSRF lorsque les positions d'un actif franchissent ou stationnent dans la zone. |
| **Geofabrik** | Miroir quotidien d'extraits OpenStreetMap `.osm.pbf` par pays ou région (`africa/senegal-and-gambia`, `africa/ivory-coast`, etc.). |
| **geoBoundaries** | Base académique ouverte de polygones administratifs mondiaux (`CC-BY-4.0`), utilisée en repli après COD-AB. |
| **GiST** | *Generalized Search Tree*, type d'index spatial PostGIS et d'indexation arborescente `ltree`. |
| **`go-pmtiles`** | Binaire Go (v`1.31.2`) embarqué dans le worker pour extraire une emprise `.pmtiles` depuis un catalogue Protomaps global. |
| **GTFS** | *General Transit Feed Specification* (archives ZIP de fichiers CSV `agency`, `stops`, `routes`, `trips`, `stop_times`, `calendar`, `calendar_dates`). |
| **Horaires `>= 24:00:00`** | Convention GTFS représentant les dessertes après minuit rattachées au jour de service précédent (ex. `25:15:00`), supportée par `gtfs.parser.ts`. |
| **HMAC-SHA256 (`X-OAM-Signature`)** | Signature cryptographique `sha256=<hex>` jointe aux webhooks de géofencing pour authentifier les événements côté serveur client. |
| **Hot-swap atomique (`versioned-dir.ts`)** | Création d'un nouveau répertoire horodaté suivie d'une bascule atomique du pointeur de version courante sans interruption de lecture. |
| **`immutable_unaccent`** | Fonction SQL immuable encapsulant `unaccent` pour permettre son indexation directe dans PostgreSQL/PostGIS. |
| **Isochrone (16×6)** | Polygone d'accessibilité calculé côté OSRM en sondant 16 azimuts × 6 distances radiales vers le moteur `/table`. |
| **`isOpenNow`** | Indicateur booléen calculé en temps réel sur un POI grâce au parseur complet de syntaxe OSM `opening_hours` ([opening-hours.ts](../../src/public-api/places/opening-hours.ts)). |
| **Latérite (`#C4502A`)** | Couleur primaire officielle du système de marque OpenAfricaMaps ([brand/tokens.json](../../brand/tokens.json)). |
| **`ltree`** | Extension PostgreSQL matérialisant le chemin hiérarchique d'une zone administrative pour requêter ancêtres et descendants en O(1) via GiST. |
| **MapLibre GL JS** | Moteur de rendu WebGL open-source utilisé par `/playground` et pris en charge via `createMapLibreOptions` du SDK. |
| **MLD (`osrm-routed --algorithm mld`)** | *Multi-Level Dijkstra*, algorithme OSRM retenu pour permettre personnalisations de profils et rechargements efficaces. |
| **`moto` / `tricycle`** | Profils Lua OSRM calibrés pour les moto-taxis (zemidjan, boda-boda, okada) et tricycles utilitaires en Afrique. |
| **MVT (`.mvt` / Mapbox Vector Tiles)** | Tuiles vectorielles Protobuf servies à la volée depuis PMTiles ou PostGIS, et décodées côté serveur pour le rendu SVG statique. |
| **NEAREST (Résolution)** | Troisième niveau de repli du géocodage inversé lorsque ni polygone administratif ni cellule Voronoï ne correspond. |
| **`oam` (CLI)** | Outil en ligne de commande d'exploitation (`oam add`, `oam import`, `oam doctor`, `oam schedule`, etc.). |
| **`OAM_PUBLIC_KEYS`** | Clés API à privilèges restreints utilisables côté navigateur (avec `OAM_KEY_ALLOWED_ORIGINS`), sans accès aux endpoints coûteux (`/matrix`, `/optimize`). |
| **OAuth / `Authorization: Bearer`** | En-tête standard transportant la clé API ou le jeton admin (`X-API-Key` et `X-Admin-Token` également supportés). |
| **Offline Pack** | Bundle `.pmtiles` borné à une `bbox` et un `maxzoom`, téléchargeable par blocs avec support HTTP `Range 206` et contrôle SHA-256. |
| **`osm2pgsql`** | Outil C++ chargeant rapidement les entités OSM (rues, localités) dans la table temporaire `osm_staging` avant enrichissement PostGIS. |
| **`osmium-tool`** | Outil C++ utilisé par `src/sync/pbf/` pour filtrer et exporter en flux continu les POI depuis un `.osm.pbf`. |
| **OSRM** | *Open Source Routing Machine*, moteur principal de calcul d'itinéraires, matrices, isochrones, *map-matching* et tournées (`trip`). |
| **Overture Maps Places** | Source complémentaire de POI ingérée par `OverturePlacesEngine` pour combler les zones sous-cartographiées dans OSM. |
| **Panoramax** | Réseau fédéré et libre d'imagerie au niveau de la rue (API STAC sans jeton obligatoire), utilisé par défaut sur `/v1/street-view/*`. |
| **PostGIS `geometry` vs `geography`** | `geometry(SRID 4326)` sert aux intersections/indexations vectorielles et tuiles ; `geography` mesure des distances exactes en mètres sur ellipsoïde. |
| **`pg_trgm`** | Extension PostgreSQL trigramme permettant la recherche floue tolérante aux fautes de frappe (`SIMILARITY` / `%`). |
| **Planetiler (`0.10.2`)** | Générateur Java de tuiles vectorielles compilant un `.osm.pbf` en `.pmtiles` lorsque `BASEMAP_PROVIDER=oam`. |
| **Playground (`/playground`)** | Interface web embarquée de test API + carte interactive (10 onglets + générateur `cURL` + lien Console Web). |
| **Plus Codes (OLC)** | *Open Location Code* : grille alphanumérique remplaçant l'adresse postale classique (code global à 10+ caractères ou local relatif à une localité). |
| **PMTiles** | Format d'archive mono-fichier de tuiles cartographiques indexées par Hilbert, interrogeable par plages d'octets HTTP `Range`. |
| **Protomaps (`BASEMAP_PROVIDER=protomaps`)** | Fournisseur alternatif de basemap v4 (zooms z0–z15) extrait par `go-pmtiles` sans passer par Planetiler JVM. |
| **`PublicErrorCode`** | Énumération des 17 codes d'erreur normalisés retournés par `AllExceptionsFilter` / `PublicExceptionFilter`. |
| **Quartier** | Concept créatif directeur de l'identité visuelle décrite dans [brand/BRAND.md](../../brand/BRAND.md). |
| **Rate Limit pondéré (`RateLimitService`)** | Limitation par clé/IP dont le coût varie par endpoint (ex. `1` pour un géocodage simple, coût supérieur pour `/matrix` ou batch), avec repli mémoire à 10 000 entrées si Redis tombe. |
| **Regional Shards (`regional-shards.ts`)** | Partitionnement géographique des graphes OSRM multi-pays (ex. Afrique de l'Ouest/Est/Centrale/Australe/Nord) pour contenir l'empreinte RAM. |
| **`SKIP LOCKED`** | Clause PostgreSQL (`FOR UPDATE SKIP LOCKED`) assurant qu'un job de la file `GeoJob` n'est pris que par un seul worker à la fois sans blocage. |
| **Standby port `5010`** | Port temporaire utilisé par `docker/osrm/serve.sh` pour charger un nouvel index MLD avant permutation sans coupure. |
| **Static Map SVG / PNG / WebP** | Endpoint `/v1/maps/static` décodant localement les tuiles `.mvt` et générant un SVG échappé anti-XSS, ou rasterisé en PNG/WebP 1x/2x via `sharp` (`static-map.raster.ts`). |
| **SSE (`Server-Sent Events`)** | Flux unidirectionnel HTTP utilisé sur `/v1/tracking/stream` pour diffuser positions et alertes géofences avec heartbeat de 25 s. |
| **`ToolRunner`** | Abstraction exécutant `osmium`, `osrm-*`, `planetiler`, `pmtiles` et `osm2pgsql` soit localement (`OAM_TOOLS=local`) soit via conteneurs (`OAM_TOOLS=docker`). |
| **Valhalla** | Moteur de routage alternatif optionnel (mode `valhalla` ou repli `auto`), notamment utile pour le routage multimodal / isochrones natifs. |
| **Voronoï de localités** | Partitionnement géométrique générant des zones d'influence autour des nœuds `place=*` (jusqu'à 2,5 km en rurale/urbaine) pour nommer les rues sans polygones de quartier. |
| **`zoneinfo` / Horodatage OSRM** | Règles locales de profil horaire (`traffic-overrides.csv`, `OAM_TRAFFIC_PROFILE=urban`) ajustant les vitesses estimées en milieu urbain africain. |

---

[← 15. Déploiement Docker, Observabilité & CI/CD](./15-deploiement-docker-observabilite-et-ci.md) | [Accueil](./README.md) | [17. Géofencing, Tracking, Élévation, Satellite & Vue Rue →](./17-geofencing-tracking-elevation-satellite-et-vue-rue.md)
