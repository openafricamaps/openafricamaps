[Accueil](./README.md) › [14. Playground, Swagger & Identité de Marque](./14-playground-et-identite-de-marque.md) › **15. Déploiement Docker, Observabilité & CI/CD**

# 15. Déploiement Docker, Observabilité & CI/CD

> **Résumé rapide :** La stack de production repose sur des images Docker multi-étapes durcies ([Dockerfile](../../Dockerfile), [docker/worker.Dockerfile](../../docker/worker.Dockerfile) et [docker/console.Dockerfile](../../docker/console.Dockerfile)), un proxy **Caddy** TLS/HTTP3 avec cache CDN sélectif ([docker/Caddyfile](../../docker/Caddyfile)), des sondes `/health` + métriques Prometheus `/metrics` (anti-explosion de cardinalité à 200 routes) et deux workflows GitHub Actions ([ci.yml](../../.github/workflows/ci.yml), [release.yml](../../.github/workflows/release.yml)) publiant vers GHCR.

---

## 1. Topologie de Déploiement en Production

```mermaid
flowchart TD
  Client["Clients Mobile / Web / SDK"]
  Caddy["Caddy 2 Alpine (80/443 · TLS · HTTP/3 · gzip/zstd)"]
  Console["Service console (Next.js 16 standalone · Port 3001:3000)"]
  API["Service api (Node 22 Alpine · 127.0.0.1:3000 · GEO_WORKER_ENABLED=false)"]
  Worker["Service worker (OSRM + Planetiler + go-pmtiles + osmium)"]
  PG["PostGIS 16-3.4 (Port 5432 · 127.0.0.1:5433 dev)"]
  Redis["Redis 7 Alpine (Port 6379 · Cache + Rate Limit)"]
  OSRM["Cluster OSRM MLD (6 profils : ports 5001, 5003-5007)"]
  Valhalla["Valhalla Sidecar optionnel (profile: valhalla · 127.0.0.1:8002)"]
  Data["Volumes ./data/ (extracts, osrm, tiles, satellite, elevation, offline)"]

  Client --> Caddy
  Caddy -- "reverse_proxy api:3000 + X-Real-IP" --> API
  Caddy -. "console.OAM_DOMAIN optionnel" .-> Console
  Console -- "REST API + CORS (DELETE, X-API-Key, X-Admin-Token)" --> API
  API --> PG
  API --> Redis
  API --> OSRM
  API -. "ROUTING_ENGINE=valhalla|auto" .-> Valhalla
  API -- "Lecture tuiles basemap & satellite" --> Data
  Worker -- "Import + SKIP LOCKED" --> PG
  Worker -- "Ecriture MLD + PMTiles + basemap" --> Data
  OSRM -- "serve.sh (standby 5010)" --> Data
  Valhalla -. "extracts + tiles" .-> Data
```

---

## 2. Images Docker & Outillage Embarqué

La construction des conteneurs est filtrée par [.dockerignore](../../.dockerignore) afin de ne jamais embarquer `.env`, `node_modules`, `dist`, `docs`, `data/`, `.osm-cache/` ou `.git/`.

### 2.1 Image API ([Dockerfile](../../Dockerfile))

Build multi-stage basé sur `node:22-alpine` (`builder` + `runner`) utilisant **pnpm `11.17.0`** via `corepack` :
1. **`builder`** : installe les dépendances, compile `dist/` (`pnpm build`) et `dist-ops/` (`pnpm build:ops`).
2. **`runner`** : copie uniquement les artefacts de production (`dist`, `dist-ops`, `assets/`, `.prisma`, `prisma/`) et expose le port `3000`.
3. **Commande de démarrage (`CMD`)** :
   ```sh
   npx prisma migrate deploy && node dist-ops/prisma/seed.js && node dist/main
   ```
   Chaque démarrage applique automatiquement les migrations Prisma manquantes et garantit l'idempotence des 18 catégories initiales avant d'ouvrir le serveur HTTP.

### 2.2 Image Worker ([docker/worker.Dockerfile](../../docker/worker.Dockerfile))

Conçue comme un exécuteur autonome de pipelines géographiques (`OAM_TOOLS=local`, `CMD ["node", "dist/worker.js"]`) :
- **Base** : image officielle épinglée par digest `ghcr.io/project-osrm/osrm-backend@sha256:8a1b1bc9...`.
- **Étapes sources** : `node:22-bookworm-slim` (compilation Node/TS) et `eclipse-temurin:21-jre-jammy` (JVM pour Planetiler).
- **Binaires vérifiés par SHA-256** :
  - **Planetiler `0.10.2`** (SHA-256 `f310bd04...`) + wrapper [docker/bin/planetiler](../../docker/bin/planetiler).
  - **`go-pmtiles` `1.31.2`** (`amd64` / `arm64`, vérifié SHA-256).
- **Outils natifs & profils** : `osmium-tool`, `osm2pgsql`, copie des 6 profils `docker/osrm/*.lua` vers `/opt/` et wrapper CLI [docker/bin/oam](../../docker/bin/oam).

### 2.3 Conteneur Osmium dédié ([docker/osmium.Dockerfile](../../docker/osmium.Dockerfile))

Image légère `debian:bookworm-slim` installant uniquement `osmium-tool` avec `WORKDIR /data` et `ENTRYPOINT ["osmium"]`, utilisée en mode `OAM_TOOLS=docker` lorsqu'on exécute le worker directement sur l'hôte.

### 2.4 Image Console Web ([docker/console.Dockerfile](../../docker/console.Dockerfile))

Build multi-étapes `node:22-alpine` générant le bundle Next.js 16 `standalone` d'[`apps/console/`](../../apps/console) (`pnpm build` avec `NEXT_PUBLIC_OAM_API_URL`, port interne `3000`, exécuté par `CMD ["node", "server.js"]`).

---

## 3. Orchestration Compose (Dev vs Production)

### 3.1 Stack de Base ([docker-compose.yml](../../docker-compose.yml))

| Service | Image / Rôle | Ports & Partages |
|---|---|---|
| `postgres` | `postgis/postgis:16-3.4` | `127.0.0.1:5433:5432` |
| `redis` | `redis:7-alpine` | `6379` (cache + rate-limiting) |
| `osrm-car` … `osrm-bike` (6 services) | OSRM MLD via [docker/osrm/serve.sh](../../docker/osrm/serve.sh) | `5001` (`car`), `5003` (`moto`), `5004` (`tricycle`), `5005` (`truck`), `5006` (`foot`), `5007` (`bike`) partageant `./data/osrm` |
| `worker` | Worker `geo-ops` + file `SKIP LOCKED` | Lit/écrit `./data/` |
| `api` | Serveur NestJS HTTP (`GEO_WORKER_ENABLED=false`) | Port `3000:3000` (CORS autorisant `DELETE`, `X-API-Key`, `X-Admin-Token` dans [src/bootstrap/cors.ts](../../src/bootstrap/cors.ts)) |
| `console` | Console Web & Portail Développeur ([docker/console.Dockerfile](../../docker/console.Dockerfile)) | `${OAM_CONSOLE_PORT:-3001}:3000` |

> [!TIP]
> Le script [docker/osrm/serve.sh](../../docker/osrm/serve.sh) déploie les nouveaux graphes OSRM sans coupure de service en démarrant une instance temporaire sur le port de secours **`5010`** avant de basculer le trafic.

### 3.2 Surcouche Production ([docker-compose.prod.yml](../../docker-compose.prod.yml))

À combiner avec le Compose principal (`docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d`) :
- **`caddy`** (`caddy:2-alpine`) : termine TLS sur les ports `80` et `443` via `OAM_DOMAIN` et `OAM_TLS_EMAIL`.
- **`api` (surcharges)** :
  - Force `TRUST_PROXY='1'` (lecture fiable de `X-Real-IP` / `X-Forwarded-For` derrière Caddy).
  - Active `LOG_FORMAT=json` (logs structurés pour agrégateurs).
  - Restreint l'exposition HTTP sur `127.0.0.1:3000:3000` (aucun accès direct externe contournant Caddy).
- **`valhalla` (optionnel, `profiles: ['valhalla']`)** : `ghcr.io/gis-ops/docker-valhalla/valhalla:latest` sur `127.0.0.1:8002:8002`, montant `./data/extracts:/custom_files` et le volume `valhalla_tiles:/gtfs_tiles`.

---

## 4. Proxy Caddy, TLS & Politique CDN ([docker/Caddyfile](../../docker/Caddyfile))

> Référence complémentaire : [docs/deployment-cdn.md](../../docs/deployment-cdn.md).

Le `Caddyfile` configure automatiquement HTTPS, **HTTP/3**, la compression **`encode zstd gzip`**, les en-têtes de sécurité (`Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`) et transmet `X-Real-IP` à `api:3000`.

| Catégorie d'URL | En-tête / Comportement Caddy & API | Pourquoi ? |
|---|---|---|
| `/v1/tiles/*`, `/v1/maps/styles*`, `/v1/maps/static*`, `/v1/offline/packs/*/download`, `/static/maps/*` | `Cache-Control: public, max-age=3600, stale-while-revalidate=86400` + `ETag` (`304`) / `Range` (`206`) | Données cartographiques semi-statiques / versionnées ; absorbent 90 %+ de la bande passante via CDN |
| `/v1/geocode*`, `/v1/directions`, `/v1/navigation`, `/v1/places*`, `/v1/transit/*`, `/v1/tracking/*` | Pass-through non caché publiquement (cache applicatif Redis ou SSE côté API) | Préserve la vérification de clé API, les quotas de rate-limiting et le flux temps réel |
| `/v1/admin/geo/*`, `/v1/admin/console/*`, `/metrics`, `/health*` | Pass-through strict (+ firewall / token admin/metrics) | Sécurité et fraîcheur immédiate des états |

*(Le `Caddyfile` contient également un bloc commenté prêt à activer pour servir la Console Web sur `console.{$OAM_DOMAIN}` via `reverse_proxy console:3000`.)*

---

## 5. Observabilité : Sondes, Métriques & Logs

### 5.1 Sondes de Santé ([src/health/health.controller.ts](../../src/health/health.controller.ts))

| Endpoint | Type | Vérifications effectuées |
|---|---|---|
| `GET /health/live` | Liveness | Répond immédiatement `{ status: 'ok' }` tant que la boucle événementielle Node répond |
| `GET /health` | Readiness / Deep | Exécute `SELECT 1` sur PostgreSQL, `ping` sur Redis, lit `currentVersion(dataPath('tiles'))` pour le basemap actif, et interroge la première URL de `OSRM_BASE_URL` via `/nearest/v1/driving/0,0` (timeout **`3 s`**) |

### 5.2 Métriques Prometheus ([src/observability/](../../src/observability))

Exposées sur `GET /metrics` ([metrics.controller.ts](../../src/observability/metrics.controller.ts)) avec `@SkipThrottle()` :
- **Protection** : si `OAM_METRICS_TOKEN` est défini, exige `Authorization: Bearer <token>` ou `?token=<token>` comparé via `crypto.timingSafeEqual`.
- **Collecte** : `MetricsInterceptor` ([metrics.interceptor.ts](../../src/observability/metrics.interceptor.ts)) enregistre chaque requête HTTP en excluant `/metrics` elle-même.
- **Séries exportées** ([metrics.service.ts](../../src/observability/metrics.service.ts)) :
  - `oam_http_requests_total` (compteur par méthode, route normalisée et statut)
  - `oam_http_request_duration_seconds` (histogramme à **11 buckets** : `0.005`, `0.01`, `0.025`, `0.05`, `0.1`, `0.25`, `0.5`, `1`, `2.5`, `5`, `10` s)
  - `oam_process_uptime_seconds`
  - `oam_process_memory_rss_bytes`
- **Protection anti-cardinalité** : `normalizeRoutePath` regroupe les chemins paramétrés et plafonne le suivi à **`MAX_TRACKED_ROUTES = 200`** pour éviter toute saturation mémoire Prometheus.

### 5.3 Logs Structurés ([src/observability/json-logger.service.ts](../../src/observability/json-logger.service.ts))

Sous `LOG_FORMAT=json`, chaque ligne émise suit le schéma compact JSON Lines `{ ts, level, context?, msg, trace? }`, directement ingérable par Loki, Vector ou CloudWatch.

---

## 6. Durcissement Production & Dimensionnement Opérationnel

Checklist issue de [SECURITY.md](../../SECURITY.md) et des configurations Compose :
1. Définir obligatoirement un `POSTGRES_PASSWORD` fort, `OAM_ADMIN_TOKEN` et `OAM_API_KEYS` avant toute exposition publique.
2. Séparer les clés navigateurs (`OAM_PUBLIC_KEYS` + `OAM_KEY_ALLOWED_ORIGINS`) des clés serveur backend (`OAM_API_KEYS`) pour protéger `/matrix` et `/optimize`.
3. Renseigner `OAM_METRICS_TOKEN` (ou bloquer `/metrics` au niveau Caddy/pare-feu) et basculer `OAM_PLAYGROUND_ENABLED=false` sur les clusters publics stricts.
4. Adapter l'empreinte des conteneurs via `OAM_PROFILES` (désactiver les moteurs OSRM inutilisés parmi les 6 profils) et `BASEMAP_PROVIDER` (`protomaps` léger à extraire vs `oam` Planetiler).

---

## 7. Pipelines GitHub Actions (CI & Release)

| Workflow | Déclencheurs | Étapes clés |
|---|---|---|
| **[.github/workflows/ci.yml](../../.github/workflows/ci.yml)** | `push` (`main`, `master`) et `pull_request` (Node `22`, `pnpm 10`) | 1. `pnpm install --frozen-lockfile`<br>2. `pnpm prisma:generate`<br>3. `pnpm lint`<br>4. `pnpm test`<br>5. `pnpm test:e2e`<br>6. `pnpm build && pnpm build:ops`<br>7. `npx tsc -p packages/sdk/tsconfig.json --noEmit` |
| **[.github/workflows/release.yml](../../.github/workflows/release.yml)** | Tags `v*` | Build matriciel Docker avec cache GHA et publication vers `ghcr.io/<repo>/api` et `ghcr.io/<repo>/worker` |

---

[← 14. Playground, Swagger & Identité de Marque](./14-playground-et-identite-de-marque.md) | [Accueil](./README.md) | [16. Tests, Qualité, Licences & Glossaire →](./16-tests-qualite-licences-et-glossaire.md)
