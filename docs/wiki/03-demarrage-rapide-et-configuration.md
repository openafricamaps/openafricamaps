[Accueil](./README.md) › [02. Parcours Zéro-à-Héros](./02-parcours-zero-a-heros.md) › **03. Démarrage Rapide & Configuration**

# 03 — Démarrage Rapide, Bootstrap & Référence de Configuration

Ce chapitre couvre les trois modes de démarrage du projet, l'initialisation interne des processus `api` et `worker`, ainsi que la **référence exhaustive des variables d'environnement**.

---

## 1. Les 3 modes de démarrage

### Option A — Installation en une commande (`scripts/install.sh`)
Le script [`scripts/install.sh`](../../scripts/install.sh) automatise toute la mise en route sur une machine équipée de Docker + Compose :
1. Vérifie `docker` et `docker compose`.
2. Crée l'arborescence `./data/{extracts,osrm,tiles,offline,sources,tmp}` (`OAM_DATA_DIR`).
3. Copie `.env.example` vers `.env` s'il est absent, et génère automatiquement avec `openssl` un mot de passe `POSTGRES_PASSWORD`, un `OAM_ADMIN_TOKEN` et une première clé `OAM_API_KEYS` (`oam_live_...`).
4. Démarre `postgres`, `redis`, `api`, `worker`.
5. Exécute `prisma migrate deploy` et `node dist-ops/prisma/seed.js` dans le conteneur `api`.
6. Ajoute et importe séquentiellement chaque pays passé en argument (défaut : `ml`) avec `oam add` puis `oam import <code\> --wait`.

```bash
git clone https://github.com/openafricamaps/openafricamaps.git
cd openafricamaps
./scripts/install.sh ml sn
```

### Option B — Manuel via Docker Compose ([`docker-compose.yml`](../../docker-compose.yml))
```bash
cp .env.example .env            # Ajuster POSTGRES_PASSWORD, OAM_ADMIN_TOKEN, etc.
docker compose up -d            # Démarre postgres, redis, 6x osrm-*, worker, api
docker compose exec worker oam doctor
docker compose exec worker oam add ml
docker compose exec worker oam import ml --wait
```
En production avec TLS automatique Caddy (+ sidecar Valhalla optionnel) :
```bash
OAM_DOMAIN=maps.mondomaine.org OAM_TLS_EMAIL=ops@mondomaine.org \
  docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile valhalla up -d
```

### Option C — Développement API natif (hors conteneur)
Voir [02 — Parcours Zéro-à-Héros (Partie III)](./02-parcours-zero-a-heros.md#partie-iii--mise-en-place-dev-tests--premier-pr).

---

## 2. Séquence de Bootstrap des processus

### A. Processus API HTTP (`src/main.ts` + `src/bootstrap/*`)
Lors du démarrage de [`src/main.ts`](../../src/main.ts), l'application NestJS exécute dans l'ordre :
1. **Logger** (`src/main.ts:20-24`) : si `LOG_FORMAT=json`, active [`JsonLoggerService`](../../src/observability/json-logger.service.ts) pour émettre du JSON mono-ligne sur stdout/stderr.
2. **Proxy de confiance** (`configureProxy` dans [`http-config.ts:13-18`](../../src/bootstrap/http-config.ts#L13-L18)) : configure Express `trust proxy` selon `TRUST_PROXY` (`1`, `2`, `true`, etc.) afin que `req.ip` reflète l'IP client réelle derrière Caddy/Nginx/Cloudflare.
3. **Hooks d'arrêt propre** (`app.enableShutdownHooks()`) : permet la fermeture gracieuse du pool Prisma et de Redis sur `SIGTERM`.
4. **Sécurité HTTP & Compression** (`src/main.ts:29-45`) :
   - `helmet` avec `crossOriginResourcePolicy: { policy: 'cross-origin' }` (indispensable pour que MapLibre charge les tuiles, polices et sprites depuis un autre domaine) et CSP autorisant `unpkg.com` + `blob:` workers pour MapLibre dans le Playground.
   - `compression()` pour la compression HTTP Express.
5. **CORS** (`configureCors` dans [`cors.ts:12-38`](../../src/bootstrap/cors.ts#L12-L38)) : ouvert à toutes origines par défaut (aucun cookie n'est utilisé), ou restreint aux origines listées dans `CORS_ORIGIN`. Méthodes autorisées : `GET`, `POST`, `PATCH`, `OPTIONS`. En-têtes exposés : `X-Request-Id`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, `Retry-After`.
6. **Filtre, Validation & Préfixe global** (`configureHttp` dans [`http-config.ts:21-41`](../../src/bootstrap/http-config.ts#L21-L41)) :
   - `AllExceptionsFilter` global (les contrôleurs publics surchargent ensuite avec `PublicExceptionFilter`).
   - `ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true, transformOptions: { enableImplicitConversion: true } })`.
   - Préfixe global `/v1`, à l'exclusion de `/health`, `/health/*path`, `/metrics`, `/playground`, `/playground/*path`.
7. **Assets statiques & Playground** (`http-config.ts:48-67`) :
   - `/static/maps/` → `assets/maps/` (cache HTTP 30 jours `maxAge: '30d'`).
   - `/playground` → `assets/playground/index.html` (cache 1 h, désactivable avec `OAM_PLAYGROUND_ENABLED=false`).
8. **OpenAPI / Swagger** (`setupSwagger` dans [`swagger.ts`](../../src/bootstrap/swagger.ts)) : monté à `/v1/docs` avec deux schémas d'authentification (`ApiKey` et `bearer`).
9. **Écoute réseau** : `0.0.0.0:${PORT ?? 3000}`.

### B. Processus Worker (`src/worker.ts`) et CLI (`src/cli/oam.ts`)
- [`src/worker.ts`](../../src/worker.ts) force `process.env.GEO_WORKER_ENABLED = 'true'`, crée un contexte NestJS sans serveur HTTP (`WorkerModule`) et active les shutdown hooks. Il fait tourner [`GeoJobRunner`](../../src/geo-ops/geo-job.runner.ts) (scrutation toutes les 5 s + récupération des jobs orphelins au démarrage) et [`UpdateCheckService`](../../src/geo-ops/schedule/update-check.service.ts) (vérification des échéances toutes les 10 min).
- [`src/cli/oam.ts`](../../src/cli/oam.ts) force `process.env.GEO_WORKER_ENABLED = 'false'` et ouvre le même `WorkerModule` le temps d'une commande.

---

## 3. Référence exhaustive des variables d'environnement

Sources vérifiées : [`.env.example`](../../.env.example), [`docker-compose.yml`](../../docker-compose.yml), [`docker-compose.prod.yml`](../../docker-compose.prod.yml) et les appels `process.env` dans `src/`.

### Serveur & Infrastructure globale

| Variable | Défaut (`.env.example` / code) | Rôle & Comportement |
| :--- | :--- | :--- |
| `PORT` | `3000` | Port d'écoute HTTP de l'API NestJS (`src/main.ts:53`) |
| `NODE_ENV` | `development` | Mode Node ; si `production`, active SSL PostgreSQL par défaut et réduit les logs SQL Prisma (`pg-pool.factory.ts:17`, `prisma.service.ts:30`) |
| `TRUST_PROXY` | *(vide)* | Nombre de sauts proxy (`1`, `2`…) ou `true` pour Express `trust proxy` (`http-config.ts:13-18`) |
| `CORS_ORIGIN` | *(vide = `*`)* | Liste d'origines autorisées séparées par des virgules (`cors.ts:13-16`) |
| `TZ` | `UTC` | Fuseau système utilisé pour évaluer `OAM_UPDATE_WINDOW` et les crons |

### PostgreSQL + PostGIS & Redis

| Variable | Défaut | Rôle & Comportement |
| :--- | :--- | :--- |
| `POSTGRES_USER` | `postgres` | Utilisateur PostgreSQL utilisé par Docker Compose |
| `POSTGRES_PASSWORD` | `postgres` | **Requis en production.** Mot de passe PostgreSQL |
| `POSTGRES_DB` | `oam` | Nom de la base de données |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5433/oam?schema=public` | Chaîne de connexion Prisma + `pg` + `osm2pgsql`. SSL activé auto pour `render.com`, `supabase`, `neon`, `sslmode=require` ou `NODE_ENV=production` |
| `REDIS_URL` | `redis://localhost:6379` | URL Redis. Si absent ou Redis hors ligne, `RedisService` dégrade silencieusement et `RateLimitService` utilise un repli mémoire |
| `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` | `localhost`, `6379`, *(vide)* | Alternatives si `REDIS_URL` n'est pas défini (`redis-client.factory.ts:24-36`) |

### Contrôle d'accès, Clés API & Rate Limiting

| Variable | Défaut | Rôle & Comportement |
| :--- | :--- | :--- |
| `OAM_API_KEYS` | *(vide = API ouverte)* | Clés serveur séparées par `,`, `;` ou saut de ligne. Supporte les modificateurs inline : `secret\|scopes=tiles,styles\|origins=app.example.com\|rpm=1200` |
| `OAM_PUBLIC_KEYS` | *(vide)* | Clés navigateur/mobile restreintes par défaut aux scopes `tiles,styles,geocode,places` et à `OAM_KEY_ALLOWED_ORIGINS` |
| `OAM_KEY_ALLOWED_ORIGINS` | *(vide)* | Hostnames ou wildcards (`app.mali.org,*.example.com`) vérifiés sur les en-têtes `Origin` / `Referer` |
| `OAM_API_KEYS_FILE` | *(vide)* | Chemin vers un fichier manifeste JSON de clés, rechargé à chaud toutes les 15 s sur changement de `mtimeMs` |
| `OAM_RATE_LIMIT_PER_MINUTE` | `600` | Quota par minute par clé (ou par IP en mode ouvert). `0` désactive le quota (`api-key.guard.ts:443-454`) |
| `THROTTLE_TTL`, `THROTTLE_LIMIT` | `60`, `100` | Fenêtre (sec) et limite du `ThrottlerGuard` global (hors surface publique `/v1/*` qui utilise `ApiKeyGuard`) (`infrastructure.modules.ts:13-18`) |
| `OAM_ADMIN_TOKEN` | *(vide = admin fermé)* | **Requis en production pour `/v1/admin/geo/*`.** Sans lui, l'admin répond `503 ServiceUnavailable` |
| `OAM_METRICS_TOKEN` | *(vide)* | Token Bearer ou `?token=` optionnel pour protéger `GET /metrics` |

### Routage (OSRM, Valhalla, Trafic & Shards)

| Variable | Défaut | Rôle & Comportement |
| :--- | :--- | :--- |
| `OAM_ROUTING_ENGINE` | `osrm` | Sélecteur du moteur : `osrm`, `valhalla` ou `auto` (`osrm` puis `valhalla`) |
| `OSRM_BASE_URL` | `http://localhost:5001` | URL(s) OSRM profil voiture (virgule = repli en cascade) |
| `OSRM_MOTO_URL` | *(vide dans code, `:5003` en Compose)* | URL(s) OSRM moto ; repli sur `OSRM_BASE_URL` si vide |
| `OSRM_TRICYCLE_URL` | *(vide dans code, `:5004` en Compose)* | URL(s) OSRM tricycle ; repli sur `OSRM_BASE_URL` si vide |
| `OSRM_TRUCK_URL` | *(vide dans code, `:5005` en Compose)* | URL(s) OSRM camion ; repli sur `OSRM_BASE_URL` si vide |
| `OSRM_FOOT_URL` | *(vide dans code, `:5006` en Compose)* | URL(s) OSRM piéton ; **aucun repli sur voiture** |
| `OSRM_BIKE_URL` | *(vide dans code, `:5007` en Compose)* | URL(s) OSRM vélo ; **aucun repli sur voiture** |
| `VALHALLA_BASE_URL` | *(vide)* | URL du sidecar Valhalla (ex. `http://localhost:8002`) |
| `VALHALLA_TIMEOUT_MS` | `10000` | Timeout des requêtes HTTP vers Valhalla en ms |
| `OAM_ROUTING_SHARDS` | `continent` (`single`) | `continent` (un graphe unifié `all`) ou `regional` (`north`, `west`, `central`, `east`, `southern`) |
| `OAM_PROFILES` | *(vide = tous)* | Profils OSRM à construire parmi `car,moto,tricycle,truck,foot,bicycle` |
| `OAM_ROUTING_AFTER_IMPORT` | `true` | Mettre `false` pour ne pas lancer `REBUILD_ROUTING` automatiquement après un `IMPORT_COUNTRY` |
| `OAM_TRAFFIC_PROFILE` | *(vide = `1.0`)* | Mettre `urban` pour appliquer un multiplicateur de congestion aux heures de pointe en semaine (`traffic-profile.ts`) |
| `OAM_LEFT_HAND_DRIVING` | *(dynamique par shard)* | Variable Lua injectée par `routing.pipeline.ts` dans `osrm-extract` quand un shard est à conduite à gauche |

### Cartes, Tuiles & Packs Offline

| Variable | Défaut | Rôle & Comportement |
| :--- | :--- | :--- |
| `OAM_PUBLIC_URL` | *(vide = déduit de la requête)* | URL publique de base (ex. `https://maps.mondomaine.org`) utilisée dans les URLs de styles et tuiles |
| `OAM_BASEMAP_PROVIDER` | `oam` | Fournisseur de fond de carte : `oam` (Planetiler OpenMapTiles) ou `protomaps` (`pmtiles extract` monde) |
| `OAM_PROTOMAPS_BUILDS_URL` | *(serveur Protomaps)* | Surcharge l'index JSON des builds quotidiens Protomaps |
| `OAM_PROTOMAPS_FILES_URL` | *(serveur Protomaps)* | Surcharge l'URL de base des fichiers `.pmtiles` Protomaps |
| `OAM_PLANETILER_MEMORY` | `2g` | Heap Java `-Xmx` passée à Planetiler lors de `BUILD_TILES` |
| `OAM_TILES_AFTER_IMPORT` | `true` | Mettre `false` pour ne pas lancer `BUILD_TILES` automatiquement après un import pays |

### Import, Outils, Mises à jour, Recherche & Observabilité

| Variable | Défaut | Rôle & Comportement |
| :--- | :--- | :--- |
| `GEO_WORKER_ENABLED` | `true` (`false` sur `api` Compose) | Active ou désactive `GeoJobRunner` et `UpdateCheckService` dans le processus |
| `OAM_DATA_DIR` | `./data` | Racine du stockage sur disque (`extracts`, `osrm`, `tiles`, `offline`, `sources`, `tmp`) |
| `OAM_TOOLS` | `docker` (`local` dans `worker` image) | `docker` (un conteneur par outil) ou `local` (binaires sur `PATH`) |
| `OAM_DOCKER_NETWORK` | `openafricamaps_default` | Réseau Docker passé à `osm2pgsql` en mode `OAM_TOOLS=docker` |
| `OAM_DOCKER_DB_HOST` | `postgres` | Nom d'hôte PostgreSQL vu depuis le conteneur `osm2pgsql` en mode `docker` |
| `OAM_OSMIUM_IMAGE`, `OAM_OSM2PGSQL_IMAGE`, `OAM_OSRM_IMAGE`, `OAM_PLANETILER_IMAGE`, `OAM_PMTILES_IMAGE` | *(images épinglées dans `tool-runner.ts`)* | Permettent de surcharger les images Docker d'outillage |
| `OAM_OSRM_PROFILES_DIR` | `/opt` | Dossier des profils `.lua` en mode `OAM_TOOLS=local` |
| `OAM_EXTRACTS_BASE_URL` | `https://download.geofabrik.de` | Miroir Geofabrik pour le téléchargement des `.osm.pbf` |
| `OAM_UPDATE_SCHEDULE` | `weekly` | Fréquence globale par défaut : `manual`, `daily`, `weekly`, `monthly` ou cron 5 champs |
| `OAM_UPDATE_WINDOW` | `02:00-05:00` | Plage horaire des vérifications automatiques (ignorée pour les crons) |
| `GEOCODING_LIMIT` | `6` | Limite par défaut du sous-moteur de géocodage local |
| `GEOCODING_CACHE_TTL_SECONDS` | `86400` | TTL (24 h) du cache géocodage |
| `LOG_FORMAT` | *(texte Nest)* | Mettre `json` pour des logs JSON structurés mono-ligne (`JsonLoggerService`) |
| `OAM_PLAYGROUND_ENABLED` | `true` | Mettre `false` pour désactiver `/playground` |
| `OAM_ERRORS_DOCS_URL` | *(URL GitHub `docs/errors.md`)* | Surcharge l'URL du champ `error.docs` renvoyé par `PublicExceptionFilter` |
| `OAM_DOMAIN`, `OAM_TLS_EMAIL` | `localhost`, `admin@example.org` | Variables du `docker-compose.prod.yml` et du `Caddyfile` |
| `OAM_ADMIN_TOKEN` | *(vide = admin bloqué `503`)* | Protège `/v1/admin/geo/*` et `/v1/admin/console/*` |

### Élévation (DEM), Satellite, Vue Rue, Tracking & Console Web

| Variable | Défaut | Rôle & Comportement |
| :--- | :--- | :--- |
| `OAM_ELEVATION_PROVIDER` | `auto` | Source altimétrique : `auto` (`local → remote → open-meteo`), `local`, `remote` ou `open-meteo` |
| `OAM_ELEVATION_TILES_URL` | *(vide)* | Template HTTP de tuiles Terrarium RGB (`{z}/{x}/{y}.png`) pour le mode `remote`/`auto` |
| `OAM_ELEVATION_ZOOM` | `12` | Niveau de zoom Terrarium échantillonné (`0..15`) |
| `OAM_OPEN_METEO_ELEVATION_URL` | `https://api.open-meteo.com/v1/elevation` | Point de repli Open-Meteo ; mettre `off` ou `none` sur nœud strictement *air-gapped* |
| `OAM_SATELLITE_TILES_URL` | *(vide)* | Template tuiles satellite distant ; si vide, lit `data/tiles/satellite/current/satellite.pmtiles` |
| `OAM_SATELLITE_ATTRIBUTION` | `© Sentinel-2 Cloudless · OpenAfricaMaps` | Attribution injectée dans les styles `satellite` et `hybrid` |
| `OAM_SATELLITE_MAXZOOM` | `14` | Zoom maximal servi par `/v1/tiles/satellite/{z}/{x}/{y}` (`0..22`) |
| `OAM_STREET_VIEW_PROVIDER` | `panoramax` | Imagerie de rue : `panoramax`, `mapillary`, `auto` (combiné) ou `off` |
| `OAM_PANORAMAX_URL` | `https://api.panoramax.xyz/api` | URL STAC Panoramax (API publique ou instance auto-hébergée) |
| `OAM_MAPILLARY_TOKEN` | *(vide)* | Jeton OAuth Mapillary Graph API (`mapillary` / `auto`) |
| `OAM_ALLOW_LOCAL_WEBHOOKS` | `false` | Autorise `localhost`/IP privées pour webhooks géofences (dev local uniquement) |
| `OAM_PRICE_PER_1K_UNITS_USD` | `0.50` | Tarif estimatif par 1 000 unités au-delà du forfait inclus dans la Console Web |
| `OAM_CONSOLE_PORT` | `3001` | Port hôte du service `console` dans `docker-compose.yml` |
| `NEXT_PUBLIC_OAM_API_URL` | `http://localhost:3000` | URL publique de l'API NestJS utilisée par défaut dans `apps/console/` |

---

[← 02. Parcours Zéro-à-Héros](./02-parcours-zero-a-heros.md) | [Accueil](./README.md) | [04. Modèle de Données & PostGIS →](./04-modele-de-donnees-postgis.md)
