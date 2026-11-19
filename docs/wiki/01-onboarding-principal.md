[Accueil](./README.md) › **01. Guide Principal (Architecture & Compromis)**

# 01 — Guide Principal : Architecture, Invariants & Compromis

Ce document s'adresse aux **architectes, tech leads et ingénieurs seniors** souhaitant saisir en quelques minutes les invariants fondamentaux, les frontières de modules et les compromis d'ingénierie qui gouvernent OpenAfricaMaps.

---

## 1. L'insight architectural central

> **Tout ce qui est dans OpenAfricaMaps est jetable et 100 % reconstructible de manière atomique à partir de fichiers sources externes (OSM `.osm.pbf`, COD-AB, geoBoundaries, Protomaps, Overture, GTFS) ; au runtime, l'API ne dépend d'aucun service réseau tiers et lit exclusivement ses propres bases et artefacts versionnés.**

Deux conséquences structurent l'ensemble du codebase :

1. **En base (`prisma/schema.prisma:1-6`)** : aucune table n'est une « source de vérité éditée à la main » (sauf les lieux BYO `source='CUSTOM'` identifiés par leur préfixe). Chaque ré-import d'un pays recalcule ses limites, découpe les polygones (`admin_area_parts`), génère les cellules Voronoi de quartier (`DERIVED_VORONOI`), met à jour `places`/`streets` par `syncedAt` et purge les lignes disparues d'OSM.
2. **Sur disque (`src/tools/versioned-dir.ts`)** : les graphes OSRM et les archives `basemap.pmtiles` sont écrits dans des répertoires horodatés (`data/tiles/<version>/`, `data/osrm/<profile>/<version>/`) puis publiés atomiquement en basculant le pointeur texte `current`. Ni l'API HTTP ni les serveurs `osrm-routed` ne s'arrêtent pendant une reconstruction.

### Modèle mental en Python (comparaison TypeScript ↔ Python)

Si l'on devait exprimer le cœur architectural d'OpenAfricaMaps dans un service Python (FastAPI + Celery/Worker), il ressemblerait à ce double contrat :

```python
# Équivalent conceptuel de AppModule (src/app.module.ts) vs WorkerModule (src/worker.module.ts)

from dataclasses import dataclass
from typing import Protocol

class RoutingProvider(Protocol):
    name: str
    def supports(self, mode: str) -> bool: ...
    async def route(self, req: dict) -> dict: ...

@dataclass(frozen=True)
class VersionedArtifact:
    root: str           # ex: "data/tiles" ou "data/osrm/moto"
    active_version: str # lu depuis "<root>/current"

# 1. File d'import atomique sans broker externe (src/geo-ops/jobs/geo-job-queue.service.ts:90)
async def claim_next_job(db) -> str | None:
    return await db.fetch_val("""
        UPDATE geo_jobs
           SET status = 'RUNNING', started_at = NOW(), updated_at = NOW()
         WHERE id = (
             SELECT id FROM geo_jobs
              WHERE status = 'PENDING'
              ORDER BY created_at ASC
              FOR UPDATE SKIP LOCKED
              LIMIT 1
         )
        RETURNING id
    """)

# 2. Publication atomique sans interruption de service (src/tools/versioned-dir.ts)
def publish_version(root: str, version: str) -> None:
    tmp = f"{root}/current.tmp"
    write_text(tmp, version)
    os.replace(tmp, f"{root}/current")  # Bascule atomique POSIX

# 3. API en lecture seule avec dégradation silencieuse (src/redis/redis.service.ts:123)
async def remember(redis, key: str, ttl: int, compute):
    if redis.is_up:
        cached = await redis.get(key)
        if cached is not None:
            return cached
    value = await compute()  # Retombe toujours sur PostGIS / OSRM / disque
    if redis.is_up and value is not None:
        asyncio.create_task(redis.set(key, value, ex=ttl))
    return value
```

En TypeScript/NestJS, ce pattern est exactement porté par :
- [`src/app.module.ts`](../../src/app.module.ts) (serveur HTTP public + surface admin) et [`src/worker.module.ts`](../../src/worker.module.ts) (worker d'importation et contexte du CLI `oam`) ;
- [`src/geo-ops/jobs/geo-job-queue.service.ts`](../../src/geo-ops/jobs/geo-job-queue.service.ts) (`FOR UPDATE SKIP LOCKED`) ;
- [`src/tools/versioned-dir.ts`](../../src/tools/versioned-dir.ts) (`publishVersion` / `currentVersion` / `pruneVersions`) ;
- [`src/redis/redis.service.ts`](../../src/redis/redis.service.ts) (`remember` avec repli silencieux).

---

## 2. Architecture système en couches

OpenAfricaMaps sépare strictement **deux points d'entrée** partageant le même code métier (`GeoOpsModule`, `PrismaModule`, `TransitModule`) :

```mermaid
flowchart LR
  subgraph Entry["Points d'entrée (3 binaires)"]
    API["API HTTP (src/main.ts -> AppModule)"]
    WRK["Worker continu (src/worker.ts -> WorkerModule)"]
    CLI["CLI oam (src/cli/oam.ts -> WorkerModule)"]
  end

  subgraph Presentation["Couche Présentation HTTP"]
    Boot["Bootstrap (http-config.ts, cors.ts, swagger.ts)"]
    Guards["Guards (ApiKeyGuard, AdminTokenGuard, ThrottlerGuard)"]
    PubCtrl["22 Contrôleurs /v1/* (PublicApiModule)"]
    AdmCtrl["5 Contrôleurs /v1/admin/geo/* (GeoOpsModule)"]
    InfraCtrl["/health (HealthController) & /metrics (MetricsController)"]
  end

  subgraph Business["Couche Métier"]
    GeoSearch["GeoSearchService + LocalGeocodingProvider + PlusCodes"]
    Places["PublicPlacesService + OpeningHours"]
    Routing["RoutingService (OsrmProvider | ValhallaProvider)"]
    Maps["MapsService + BasemapReader + StaticSvgRenderer"]
    Transit["TransitService + GtfsImporter"]
    Pipelines["GeoPipelineService (territory, routing, tiles)"]
  end

  subgraph DataAccess["Accès Données & Exécution Externe"]
    Prisma["PrismaService (adaptateur pg + SQL PostGIS brut)"]
    Redis["RedisService / RedisAtomicService / RedisGeoService"]
    ToolRun["ToolRunner (local PATH vs docker run)"]
  end

  API --> Boot --> Guards
  Guards --> PubCtrl & AdmCtrl
  API --> InfraCtrl
  PubCtrl --> GeoSearch & Places & Routing & Maps & Transit
  AdmCtrl --> Pipelines
  WRK & CLI --> Pipelines
  GeoSearch & Places & Transit & Pipelines --> Prisma
  PubCtrl & Routing & Maps --> Redis
  Pipelines & Transit --> ToolRun
```

### Règle de séparation API vs Worker
- Dans [`docker-compose.yml`](../../docker-compose.yml#L130), le conteneur `api` démarre avec `GEO_WORKER_ENABLED=false` : [`GeoJobRunner`](../../src/geo-ops/geo-job.runner.ts#L50) et [`UpdateCheckService`](../../src/geo-ops/schedule/update-check.service.ts#L43) ne démarrent ni la boucle de scrutin de 5 s ni le scheduler de 10 min.
- Dans [`src/worker.ts`](../../src/worker.ts#L14), le processus `worker` force `GEO_WORKER_ENABLED='true'` et ne lance aucun serveur HTTP.
- En développement mono-processus (`pnpm start:dev`), `GEO_WORKER_ENABLED=true` par défaut dans `.env.example` : l'API exécute les jobs dans le même processus pour simplifier la boucle locale.
- Dans [`src/cli/oam.ts`](../../src/cli/oam.ts#L111), le CLI force `GEO_WORKER_ENABLED='false'` afin de ne pas concurrencer le worker, sauf avec `--wait` où il exécute explicitement le job dans le processus courant.

---

## 3. Les 10 grands compromis d'architecture

| # | Décision prise | Alternative écartée | Pourquoi ce choix dans le contexte africain | Référence code |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **File de jobs PostgreSQL (`FOR UPDATE SKIP LOCKED`)** | Redis + BullMQ | Un seul état persisté et transactionnel avec les tables géo, zéro perte lors d'un redémarrage sur import de 30 min, multi-workers sûrs sans verrou externe ; remplaçable derrière `GeoJobQueueService` | [`geo-job-queue.service.ts`](../../src/geo-ops/jobs/geo-job-queue.service.ts#L10-L106) |
| **2** | **Subdivision des polygones (`admin_area_parts`, ≤ 256 sommets)** | Requêter directement `ST_Contains(admin_area.boundary, pt)` | Une région ou province africaine dépasse souvent 10 000 sommets dont la bbox couvre presque tout le pays ; l'index GiST sur des morceaux ≤ 256 sommets accélère le point-dans-polygone de 10× à 100× | [`schema.prisma`](../../prisma/schema.prisma#L186-L202) |
| **3** | **Polygones Voronoi 2,5 km (`DERIVED_VORONOI`)** | Renvoyer uniquement la commune ou le centroïde le plus proche | Là où les rues n'ont ni nom ni numéro et les quartiers OSM sont de simples nœuds (`place=neighbourhood`), le Voronoi découpé à 2,5 km + frontière nationale fournit une réponse au niveau quartier | [`locality-voronoi.sql.ts`](../../src/geo-ops/engines/osm2pgsql/locality-voronoi.sql.ts#L12-L65) |
| **4** | **Service direct des PMTiles + PostGIS `ST_AsMVT` par NestJS** | Serveur de tuiles tiers dédié (Martin) | Supprime un service du graphe de déploiement, permet un basculement atomique via `data/tiles/current` sans redémarrage, expose Range HTTP `206` et applique le contrôle d'accès par clé API | [`basemap.reader.ts`](../../src/public-api/maps/basemap.reader.ts), [`tiles.controller.ts`](../../src/public-api/controllers/tiles.controller.ts) |
| **5** | **Dual basemap `oam` (Planetiler) + `protomaps` (repli automatique)** | Un seul fournisseur | `oam` garantit l'indépendance totale (OpenMapTiles z0–14) ; `protomaps` permet un démarrage rapide et léger (cut `pmtiles extract` z0–15) avec repli garanti si la découpe échoue | [`tiles.pipeline.ts`](../../src/geo-ops/pipeline/tiles.pipeline.ts#L86-L109) |
| **6** | **Non-repli sécuritaire de `walking` et `cycling` sur `car`** | Replier tous les profils sur `OSRM_BASE_URL` | `motorcycle`, `tricycle` et `truck` se replient sur `OSRM_BASE_URL` si leurs instances dédiées manquent, mais `walking` et `cycling` ne se replient **jamais** sur voiture (router des piétons sur autoroute serait dangereux) | [`osrm.config.ts`](../../src/public-api/routing/osrm/osrm.config.ts#L67-L81) |
| **7** | **Implémentations pures zéro-dépendance** (Plus Codes, MVT, SVG static, GTFS, Cron, SDK) | Bibliothèques tierces lourdes (Mapnik, Canvas, node-cron, axios, etc.) | Zéro binaire natif C++ côté API Node, images Docker Alpine minimales, temps de build rapide, maîtrise complète de la sécurité (ex. anti-XSS SVG, parser cron déterministe) | [`plus-code.ts`](../../src/public-api/geocoding/plus-code.ts), [`mvt-decoder.ts`](../../src/public-api/maps/mvt-decoder.ts), [`gtfs.parser.ts`](../../src/transit/gtfs.parser.ts), [`update-schedule.ts`](../../src/geo-ops/schedule/update-schedule.ts) |
| **8** | **Redis en dégradation silencieuse + repli mémoire borné** | Redis strict / crash si Redis absent | Sans Redis (`REDIS_URL` injoignable), `RedisService` retourne `null`, `RateLimitService` bascule sur une `Map` LRU/TTL bornée à 10 000 clés, et l'API reste 100 % disponible | [`redis.service.ts`](../../src/redis/redis.service.ts#L7-L11), [`rate-limit.service.ts`](../../src/public-api/rate-limit.service.ts#L31-L98) |
| **9** | **Exécution d'outils `local` vs `docker` via `ToolRunner`** | Monter `/var/run/docker.sock` dans le worker | En production, l'image `worker.Dockerfile` embarque `osmium`, `osm2pgsql`, `osrm-*`, `planetiler`, `pmtiles` sans socket Docker ; en dev local, chaque outil tourne en conteneur éphémère | [`tool-runner.ts`](../../src/tools/tool-runner.ts#L5-L180), [`docker/worker.Dockerfile`](../../docker/worker.Dockerfile) |
| **10** | **Rate limiting par clé/coût plutôt que throttler global par IP** | `ThrottlerGuard` IP unique sur tout `/v1` | Les réseaux mobiles et d'entreprises africains placent des milliers d'utilisateurs derrière un même NAT : la surface publique appelle `@SkipThrottle()` et délègue à `ApiKeyGuard` + `@RateLimitCost` | [`public-endpoint.decorator.ts`](../../src/public-api/decorators/public-endpoint.decorator.ts#L17-L26), [`rate-limit.service.ts`](../../src/public-api/rate-limit.service.ts#L4-L15) |

---

## 4. Ordre de lecture recommandé du codebase (« Where to go deep »)

Pour explorer le code source efficacement sans se perdre dans les 480+ fichiers TypeScript :

1. **Câblage global & Bootstrap** :
   - [`src/main.ts`](../../src/main.ts) → [`src/bootstrap/http-config.ts`](../../src/bootstrap/http-config.ts) → [`src/app.module.ts`](../../src/app.module.ts) → [`src/worker.module.ts`](../../src/worker.module.ts)
2. **Modèle de données & PostGIS** :
   - [`prisma/schema.prisma`](../../prisma/schema.prisma) → [`prisma/migrations/0001_init/migration.sql`](../../prisma/migrations/0001_init/migration.sql) → [`prisma/migrations/0002_p1_p2_features/migration.sql`](../../prisma/migrations/0002_p1_p2_features/migration.sql) → [`prisma/seed.ts`](../../prisma/seed.ts)
3. **Frontière de l'API publique** :
   - [`src/public-api/public-api.module.ts`](../../src/public-api/public-api.module.ts) → [`src/public-api/decorators/public-endpoint.decorator.ts`](../../src/public-api/decorators/public-endpoint.decorator.ts) → [`src/public-api/guards/api-key.guard.ts`](../../src/public-api/guards/api-key.guard.ts) → [`src/public-api/interceptors/envelope.interceptor.ts`](../../src/public-api/interceptors/envelope.interceptor.ts) → [`src/public-api/filters/public-exception.filter.ts`](../../src/public-api/filters/public-exception.filter.ts)
4. **Domaines métiers publics** :
   - Géocodage : [`src/public-api/geocoding/geo-search.service.ts`](../../src/public-api/geocoding/geo-search.service.ts) → [`src/public-api/geo/reverse-geocode.sql.ts`](../../src/public-api/geo/reverse-geocode.sql.ts) → [`src/public-api/geocoding/local/local-query.ts`](../../src/public-api/geocoding/local/local-query.ts)
   - Routage : [`src/public-api/routing/routing.service.ts`](../../src/public-api/routing/routing.service.ts) → [`src/public-api/routing/osrm.provider.ts`](../../src/public-api/routing/osrm.provider.ts) → [`src/public-api/routing/valhalla/valhalla.provider.ts`](../../src/public-api/routing/valhalla/valhalla.provider.ts)
   - Cartes : [`src/public-api/maps/maps.service.ts`](../../src/public-api/maps/maps.service.ts) → [`src/public-api/maps/basemap.reader.ts`](../../src/public-api/maps/basemap.reader.ts) → [`src/public-api/maps/static-map.renderer.ts`](../../src/public-api/maps/static-map.renderer.ts)
   - Transit : [`src/transit/transit.service.ts`](../../src/transit/transit.service.ts)
5. **Pipeline d'import & Opérations** :
   - [`src/geo-ops/geo-pipeline.service.ts`](../../src/geo-ops/geo-pipeline.service.ts) → [`src/geo-ops/pipeline/territory.pipeline.ts`](../../src/geo-ops/pipeline/territory.pipeline.ts) → [`src/geo-ops/pipeline/routing.pipeline.ts`](../../src/geo-ops/pipeline/routing.pipeline.ts) → [`src/geo-ops/pipeline/tiles.pipeline.ts`](../../src/geo-ops/pipeline/tiles.pipeline.ts) → [`src/geo-ops/country-boundaries.service.ts`](../../src/geo-ops/country-boundaries.service.ts) → [`src/cli/oam.ts`](../../src/cli/oam.ts)
6. **Classification OSM, Overture & SDK** :
   - [`src/sync/places/classify-osm-element.ts`](../../src/sync/places/classify-osm-element.ts) → [`src/geo-ops/engines/overture-places.engine.ts`](../../src/geo-ops/engines/overture-places.engine.ts) → [`packages/sdk/src/client.ts`](../../packages/sdk/src/client.ts)

---

[← Accueil](./README.md) | [Accueil](./README.md) | [02. Parcours Zéro-à-Héros →](./02-parcours-zero-a-heros.md)
