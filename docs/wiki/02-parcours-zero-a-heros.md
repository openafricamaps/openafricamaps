[Accueil](./README.md) › [01. Guide Principal](./01-onboarding-principal.md) › **02. Parcours Zéro-à-Héros**

# 02 — Parcours Zéro-à-Héros (Guide Complet du Nouvel Arrivant)

Ce guide part de zéro et vous amène jusqu'à votre première contribution sur OpenAfricaMaps : maîtrise des briques technologiques (avec parallèles TypeScript ↔ Python), compréhension des deux grands flux du système (requête publique et pipeline d'import), installation locale et suite de tests.

---

## Partie I — Fondations technologiques

### 1. NestJS 11 & Injection de Dépendances (comparaison Python / FastAPI)
OpenAfricaMaps utilise **NestJS 11** sur Express 5 (`@nestjs/platform-express`). Si vous venez de Python (FastAPI / Django), voici les équivalences directes dans [`src/`](../../src/) :

| Concept NestJS | Équivalent Python / FastAPI | Rôle dans OpenAfricaMaps | Exemple réel |
| :--- | :--- | :--- | :--- |
| `@Module()` | `APIRouter` + conteneur DI | Regroupe contrôleurs, services et exports | [`src/public-api/public-api.module.ts`](../../src/public-api/public-api.module.ts) |
| `NestMiddleware` | Middleware ASGI (`BaseHTTPMiddleware`) | Injecte `X-Request-Id` sur chaque requête | [`src/common/middleware/request-id.middleware.ts`](../../src/common/middleware/request-id.middleware.ts) |
| `CanActivate` (Guard) | `Depends(verify_token)` | Contrôle clé API, scopes, `Origin`, rate limit ou token admin | [`ApiKeyGuard`](../../src/public-api/guards/api-key.guard.ts), [`AdminTokenGuard`](../../src/common/guards/admin-token.guard.ts) |
| `NestInterceptor` | Décorateur / middleware post-handler | Enveloppe JSON uniforme et métriques Prometheus | [`EnvelopeInterceptor`](../../src/public-api/interceptors/envelope.interceptor.ts), [`MetricsInterceptor`](../../src/observability/metrics.interceptor.ts) |
| `ExceptionFilter` | `@app.exception_handler(...)` | Convertit toute erreur en contrat JSON stable | [`PublicExceptionFilter`](../../src/public-api/filters/public-exception.filter.ts) |
| `ValidationPipe` | Validation Pydantic automatique | Valide DTOs `class-validator` et rejette champs inconnus | [`src/bootstrap/http-config.ts#L23-L30`](../../src/bootstrap/http-config.ts#L23-L30) |

### 2. PostgreSQL 16 + PostGIS 3.4 & Prisma 7 (`@prisma/adapter-pg`)
- **Prisma 7** gère le schéma relationnel ([`prisma/schema.prisma`](../../prisma/schema.prisma)) via un pool `pg` natif ([`pg-pool.factory.ts`](../../src/prisma/pg-pool.factory.ts)).
- **PostGIS** stocke deux familles de types spatiaux :
  - `geometry(..., 4326)` : coordonnées planaires longitude/latitude (WGS84), idéal pour le découpage topologique (`ST_Subdivide`, `ST_Intersection`), les tuiles (`ST_Transform(..., 3857)`, `ST_AsMVT`) et les index GiST rapides sur polygones.
  - `geography(Point, 4326)` : coordonnées sphériques où les distances sont directement exprimées en **mètres** (`ST_DWithin`, `ST_Distance`, opérateur `<->` de plus proche voisin).
- **Extensions clés** :
  - `ltree` : chemin hiérarchique matérialisé (`ml.bamako.commune_vi`) permettant de remonter l'arbre administratif en une seule requête d'ancêtres (`@>`).
  - `pg_trgm` + `unaccent` + `immutable_unaccent` : recherche floue tolérante aux fautes de frappe et aux accents (`Ségou` = `Segou`) indexée en GIN.
  - `btree_gist` : support d'index composites spatiaux/scalaires.

### 3. MVT (Mapbox Vector Tiles) & PMTiles
- Une **tuile vectorielle (MVT / `.pbf`)** contient des géométries encodées en Protobuf (grille locale 4096 × 4096) et leurs attributs. Le client (MapLibre) les dessine côté navigateur selon un fichier JSON de **style**.
- **PMTiles** est un format d'archive unique qui regroupe des millions de tuiles vectorielles avec un index hiérarchique interne. Un client lit n'importe quelle tuile par simple requête HTTP `Range: bytes=start-end` sans serveur de tuiles intermédiaire.

### 4. OSRM MLD & Valhalla
- **OSRM (Open Source Routing Machine)** utilise l'algorithme **MLD** (Multi-Level Dijkstra) en 3 phases hors ligne :
  1. `osrm-extract` : applique un profil Lua (`car.lua`, `moto.lua`, `tricycle.lua`, `truck.lua`, `foot.lua`, `bicycle.lua`) sur le `.osm.pbf`.
  2. `osrm-partition` : découpe le graphe routier en cellules hiérarchiques.
  3. `osrm-customize` : calcule les poids/vitesses des arêtes (et applique `traffic-overrides.csv` si présent).
- **Valhalla** est un moteur optionnel (activé par `--profile valhalla`) supportant des costings dynamiques et des **isochrones polygonales natives**.

### 5. Google Plus Codes (Open Location Code) & GTFS
- **Plus Codes** : système de grille mondiale en base 20 (`23456789CFGHJMPQRVWX`) produisant des adresses courtes partout sur Terre même sans rue ni numéro (ex. `7C4HJXQ9+22` à Bamako). Implémenté sans dépendance dans [`src/public-api/geocoding/plus-code.ts`](../../src/public-api/geocoding/plus-code.ts).
- **GTFS** (General Transit Feed Specification) : standard ZIP composé de fichiers CSV (`stops.txt`, `routes.txt`, `trips.txt`, `stop_times.txt`, `agency.txt`) décrivant les réseaux de transport collectif et leurs horaires.

---

## Partie II — Anatomie du projet : les 2 flux de bout en bout

### Flux A — Vie d'une requête publique (`GET /v1/geocode/reverse`)

```mermaid
sequenceDiagram
  autonumber
  participant C as Client HTTP / SDK
  participant MW as RequestIdMiddleware
  participant G as ApiKeyGuard & RateLimit
  participant Ctrl as GeocodeReverseController
  participant SQL as reverseGeocode + PostGIS
  participant Search as GeoSearchService (si detail=address)
  participant Env as EnvelopeInterceptor

  C->>MW: "GET /v1/geocode/reverse?at=12.6392,-8.0028&detail=address"
  MW->>G: "Attache req.requestId & X-Request-Id"
  G->>G: "Vérifie clé Bearer/?key=, scope geocode, Origin, quota Redis/mémoire"
  G->>Ctrl: "Autorisé (200 OK sur garde)"
  Ctrl->>Ctrl: "parseLatLng(at, 'at') -> validation WGS84 (-90..90, -180..180)"
  Ctrl->>SQL: "coveredCountryAt -> deepestAreaAt (admin_area_parts) + localityCovering + nearestLandmarkNear"
  SQL-->>Ctrl: "country, breadcrumb, locality (OSM/Voronoi/Nearest), landmark 500m, plusCode"
  opt detail === 'address'
    Ctrl->>Search: "streetDetail(point) via table streets (tolérant aux pannes)"
    Search-->>Ctrl: "road / houseNumber / displayName ou null"
  end
  Ctrl->>Env: "Retourne { data }"
  Env-->>C: "JSON { data, meta, attribution: [OSM ODbL, COD-AB CC-BY-IGO], requestId }"
```

### Flux B — Vie d'un import complet (`oam import ml --wait`)

```mermaid
sequenceDiagram
  autonumber
  participant Op as Opérateur (CLI oam)
  participant Launcher as GeoJobLauncherService
  participant PG as PostgreSQL + PostGIS
  participant Pipe as runTerritoryImport
  participant Tools as ToolRunner (osmium, osm2pgsql, osrm, planetiler/pmtiles)
  participant Disk as Stockage ./data

  Op->>Launcher: "oam import ml --wait"
  Launcher->>PG: "Enfile IMPORT_COUNTRY (status=PENDING) + 7 étapes"
  Op->>Pipe: "GeoJobExecutorService.runNow(jobId)"
  Pipe->>PG: "1. Cascade frontières: COD-AB -> geoBoundaries -> (sinon différé OSM)"
  Pipe->>Tools: "2. Télécharge africa/mali-latest.osm.pbf (Geofabrik) dans data/extracts"
  Pipe->>Tools: "3. osm2pgsql -> charge schéma osm_staging"
  Pipe->>PG: "4. Import localities + Voronoi 2.5 km + streets + places + geo_names"
  Pipe->>PG: "5. Calcule stats, passe country.status = READY, écrit lastImportedAt"
  Launcher->>PG: "6. Enfile REBUILD_ROUTING & BUILD_TILES"
  Pipe->>Tools: "7. REBUILD_ROUTING: osmium merge -> osrm-extract/partition/customize -> bascule current"
  Pipe->>Tools: "8. BUILD_TILES: Planetiler (oam) ou pmtiles extract (protomaps) -> bascule current"
  Disk-->>Op: "API et serveurs OSRM servent les nouvelles données sans redémarrage"
```

---

## Partie III — Mise en place Dev, Tests & Premier PR

### 1. Prérequis locaux
- **Node.js 22** et **pnpm** (v10/v11, cf. `.github/workflows/ci.yml` et `Dockerfile`).
- **Docker** et **Docker Compose** (pour `postgres` PostGIS 16-3.4, `redis` 7-alpine, et les outils en mode `OAM_TOOLS=docker`).

### 2. Installation hybride recommandée en développement
L'API tourne en natif avec rechargement à chaud (`pnpm start:dev`), tandis que Postgres, Redis et les outils SIG tournent dans Docker ([`README.md#L130-L143`](../../README.md#L130-L143), [`CONTRIBUTING.md#L5-L15`](../../CONTRIBUTING.md#L5-L15)) :

```bash
# 1. Dépendances Node & variables locales
pnpm install
cp .env.example .env

# 2. Démarrer PostgreSQL + PostGIS et Redis
docker compose up -d postgres redis

# 3. Générer le client Prisma, appliquer les migrations et peupler les 18 catégories
pnpm prisma:generate
pnpm db:migrate
pnpm seed

# 4. Construire l'image outillage osmium (une seule fois en mode OAM_TOOLS=docker)
docker build -f docker/osmium.Dockerfile -t openafricamaps-osmium .

# 5. Lancer l'API en mode watch (les jobs tournent in-process si GEO_WORKER_ENABLED=true)
pnpm start:dev
```

Dans un second terminal, vérifier l'environnement et importer un premier pays :

```bash
pnpm oam doctor
pnpm oam add ml
pnpm oam import ml --wait
```

### 3. Scripts NPM disponibles ([`package.json#L8-L29`](../../package.json#L8-L29))

| Commande | Action |
| :--- | :--- |
| `pnpm start:dev` | Démarre l'API NestJS en mode watch (`src/main.ts`) |
| `pnpm worker:dev` | Démarre uniquement le processus worker via `ts-node src/worker.ts` |
| `pnpm oam <cmd>` | Exécute le CLI d'administration via `ts-node src/cli/oam.ts` |
| `pnpm build` / `pnpm build:ops` | Compile `src/` dans `dist/` (`nest build`) et `prisma/seed.ts` dans `dist-ops/` |
| `pnpm test` | Exécute les **36 suites de tests unitaires** Jest (`src/**/*.spec.ts`) |
| `pnpm test:e2e` | Exécute les tests de contrat HTTP Supertest (`test/public-api.e2e-spec.ts`, sans BDD requise) |
| `pnpm test:cov` / `pnpm test:watch` | Couverture de code / mode interactif |
| `pnpm lint` / `pnpm format` | ESLint `--fix` / Prettier |
| `pnpm prisma:generate` / `pnpm db:migrate` / `pnpm seed` | Génération client Prisma, déploiement migrations et seed catégories |

### 4. Navigation rapide et règles pour contribuer ([`CONTRIBUTING.md`](../../CONTRIBUTING.md))
- **Logique pure hors contrôleurs** : toute logique testable (calculs géométriques, scoring, parsing CSV/MVT, planification) vit dans des fonctions pures sans dépendance NestJS.
- **Contrat d'exposition publique** : tout nouvel endpoint public doit être ajouté dans [`root-resources.ts`](../../src/public-api/controllers/root-resources.ts) (vérifié automatiquement par [`root-resources.spec.ts`](../../src/public-api/controllers/root-resources.spec.ts)) et reflété dans [`root-capabilities.ts`](../../src/public-api/controllers/root-capabilities.ts).
- **Ajout ou amélioration d'un pays africain** : éditer [`src/geo-ops/catalog/africa-countries.ts`](../../src/geo-ops/catalog/africa-countries.ts) et mettre à jour [`africa-countries.spec.ts`](../../src/geo-ops/catalog/africa-countries.spec.ts).
- **Avant toute PR** : `pnpm test`, `pnpm test:e2e`, `pnpm build`, `pnpm build:ops`, `npx tsc -p packages/sdk/tsconfig.json --noEmit` et le lint doivent passer.

---

[← 01. Guide Principal](./01-onboarding-principal.md) | [Accueil](./README.md) | [03. Démarrage Rapide & Configuration →](./03-demarrage-rapide-et-configuration.md)
