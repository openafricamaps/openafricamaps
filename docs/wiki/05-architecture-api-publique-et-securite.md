[Accueil](./README.md) › [04. Modèle de Données & PostGIS](./04-modele-de-donnees-postgis.md) › **05. Architecture API Publique & Sécurité**

# 05 — Architecture de l'API Publique, Sécurité, Rate Limiting & Redis

Ce chapitre détaille le cycle de vie d'une requête publique sur `/v1/*`, le système de clés API scopées, la limitation de débit pondérée, la tolérance aux pannes Redis et le contrat des réponses et erreurs.

---

## 1. Chaîne d'exécution d'une requête publique

Chaque contrôleur public (à l'exception de `PublicRootController`, volontairement ouvert sans clé) applique le décorateur composite [`@PublicApiEndpoint()`](../../src/public-api/decorators/public-endpoint.decorator.ts#L17-L27) :

```mermaid
flowchart LR
  Req["Requête HTTP /v1/*"] --> ReqId["RequestIdMiddleware (X-Request-Id)"]
  ReqId --> Met["MetricsInterceptor (chrono hrtime)"]
  Met --> Skip["SkipThrottle (désactive ThrottlerGuard IP global)"]
  Skip --> Guard["ApiKeyGuard (clé + scope + Origin + RateLimitService)"]
  Guard --> Pipe["ValidationPipe (whitelist + forbidNonWhitelisted)"]
  Pipe --> Ctrl["Contrôleur métier"]
  Ctrl --> Env["EnvelopeInterceptor ({ data, meta, attribution, requestId })"]
  Ctrl -. "Exception" .-> Filter["PublicExceptionFilter ({ error: { code, message, field, docs, requestId } })"]
```

### Version de l'API : `/v1`
Le préfixe est posé une seule fois, dans [`configureHttp()`](../../src/bootstrap/http-config.ts) : toute route de l'API, administration comprise, répond sous `/v1/…`. Restent dehors les sondes `/health*` et `/metrics`, la page web `/legal` et les polices `/static/maps/*`, qui ne sont pas des données d'API. Un test e2e échoue si une autre route sort de `/v1`.

### Découverte & Capacités sans clé (`PublicRootController`)
Monté dans [`src/public-api/controllers/root.controller.ts`](../../src/public-api/controllers/root.controller.ts), avec `EnvelopeInterceptor` et `PublicExceptionFilter` mais **sans `ApiKeyGuard`** :
- `GET /v1` : retourne la carte des ressources ([`root-resources.ts`](../../src/public-api/controllers/root-resources.ts)) et les instructions d'authentification.
- `GET /v1/health` : état client rapide (`{ status: 'ok', timestamp }`).
- `GET /v1/capabilities` : matrice booléenne de découverte des fonctionnalités ([`root-capabilities.ts`](../../src/public-api/controllers/root-capabilities.ts)) : `places`, `search`, `geocoding`, `batchGeocoding`, `reverseGeocoding`, `plusCodes`, `buildings`, `routing`, `navigation`, `eta`, `matrix`, `mapMatching`, `routeOptimization`, `nearest`, `isochrone`, `vectorTiles`, `staticMaps`, `staticMapsRaster`, `offlineMaps` à `true` ; `trafficFlow` à `false`.

---

## 2. Enveloppe de réponse & Attributions légales obligatoires

[`EnvelopeInterceptor`](../../src/public-api/interceptors/envelope.interceptor.ts) garantit que **toute réponse JSON publique** suit exactement le même format :

```json
{
  "data": { "...": "..." },
  "meta": { "...": "..." },
  "attribution": [
    {
      "source": "OpenStreetMap",
      "license": "ODbL-1.0",
      "url": "https://www.openstreetmap.org/copyright"
    },
    {
      "source": "OCHA — Common Operational Datasets (COD-AB)",
      "license": "CC-BY-IGO",
      "url": "https://data.humdata.org/dashboards/cod"
    }
  ],
  "requestId": "req_9f12c0a1..."
}
```
*(Les flux binaires comme les tuiles `.pbf`, `.pmtiles`, et images `image/svg+xml` écrivent directement sur `Response` via `@Res()`.)*

Les deux attributions par défaut (`DEFAULT_ATTRIBUTION`) sont incluses systématiquement afin que tout client consommant lieux, adresses ou itinéraires respecte les licences **ODbL-1.0** (OpenStreetMap) et **CC-BY-IGO** (OCHA COD-AB) sans risque d'oubli (`envelope.interceptor.ts:61-70`). `GEOBOUNDARIES_ATTRIBUTION` (`CC-BY-4.0`) est également défini à la ligne 54.

---

## 3. Contrôle d'accès : Clés API scopées, Origines & Surface Admin

### A. Surface Publique (`ApiKeyGuard`, [`src/public-api/guards/api-key.guard.ts`](../../src/public-api/guards/api-key.guard.ts))
1. **Mode ouvert vs Mode protégé** :
   - Si `OAM_API_KEYS`, `OAM_PUBLIC_KEYS`, `OAM_API_KEYS_FILE` et la table PostgreSQL `api_keys` ne contiennent aucune clé active, l'API est **ouverte** et le rate limiting s'applique par adresse IP client (`ip:<ip>`).
   - Dès qu'au moins une clé est configurée, toute route non marquée `@PublicAsset()` exige une clé valide via `Authorization: Bearer <key>`, `X-API-Key` ou `?key=<key>` ([`api-key-extract.ts`](../../src/public-api/guards/api-key-extract.ts)).
   - La vérification compare systématiquement les empreintes SHA-256 de **toutes** les clés configurées avec `crypto.timingSafeEqual` sans court-circuit (`api-key.guard.ts`).
2. **Quatre sources de configuration de clés** :
   - **`OAM_API_KEYS`** : clés serveur (tous scopes autorisés par défaut). Supporte des modificateurs inline séparés par `|` (et les listes par `,`, `;` ou saut de ligne) :
     ```text
     sk_prod_123|scopes=routing,geocode|origins=api.exemple.ml|rpm=1200
     ```
   - **`OAM_PUBLIC_KEYS`** : clés navigateur/mobile restreintes par défaut aux 4 scopes `tiles,styles,geocode,places` (jamais `routing` ni `offline` sauf surcharge) et protégées par `OAM_KEY_ALLOWED_ORIGINS`.
   - **`OAM_API_KEYS_FILE`** : chemin vers un tableau JSON rechargé automatiquement toutes les **15 s** si `statSync(filePath).mtimeMs` change (rotation zéro-panne) :
     ```json
     [
       { "key": "pk_mobile_1", "public": true, "origins": ["*.mali.org"], "rpm": 300 },
       { "key": "sk_backend_2", "scopes": ["*"], "rpm": 2000 }
     ]
     ```
   - **Table PostgreSQL `api_keys` (`ApiKeysService`, [`src/console/`](../../src/console/api-keys.service.ts))** : clés dynamiques `oam_live_*` / `oam_pk_*` gérées via l'API Admin (`/v1/admin/console/keys`), mises en cache 15 s, avec suivi d'usage quotidien mis en tampon en mémoire (flush toutes les 30 s vers `api_key_usage_daily`) et `dailyQuota`.
3. **Les 6 scopes d'endpoints (`@EndpointScope`)** :
   - `geocode` : `/countries`, `/countries/:iso2/areas`, `/areas/:idOrSlug`, `/localities`, `/geocode*`
   - `places` : `/places*`, `/search`
   - `routing` : `/directions`, `/navigation`, `/eta`, `/matrix`, `/map-matching`, `/optimize`, `/nearest`, `/isochrone`
   - `styles` : `/maps/styles*`, `/maps/metadata`, `/maps/static`
   - `tiles` : `/tiles/basemap.pmtiles`, `/tiles/basemap/:z/:x/:y`, `/tiles/admin/:z/:x/:y`
   - `offline` : `/offline/packs*`
4. **Contrôle d'`Origin` / `Referer`** (`api-key.guard.ts`) : si la clé possède des `allowedOrigins`, l'hôte extrait de `Origin` (ou à défaut `Referer`) doit correspondre exactement ou à un wildcard `*.domaine.tld`. Sinon : `403 FORBIDDEN`.

### B. Surface d'administration (`/v1/admin/geo/*` & `/v1/admin/console/*`, [`AdminTokenGuard`](../../src/common/guards/admin-token.guard.ts))
- Protégée par un secret unique `OAM_ADMIN_TOKEN` via `Authorization: Bearer <token>` ou `X-Admin-Token` (comparaison SHA-256 + `timingSafeEqual`).
- **Fail-closed par conception** : si `OAM_ADMIN_TOKEN` est vide ou absent, le guard renvoie **`503 Service Unavailable`** (`The admin API is disabled`). La surface admin n'est jamais ouverte par défaut.

---

## 4. Rate Limiting pondéré (`RateLimitService`)

Implémenté dans [`src/public-api/rate-limit.service.ts`](../../src/public-api/rate-limit.service.ts) :
- **Pourquoi contourner le `ThrottlerGuard` global ?** Sur les réseaux mobiles/FAI africains, de nombreux utilisateurs partagent une même adresse IP derrière un NAT. Le `ThrottlerGuard` global (100 req / 60 s par IP) bloquerait des clients légitimes. `@PublicApiEndpoint()` inclut donc `@SkipThrottle()` et délègue à `RateLimitService` qui compte **par clé** (`key:<8 premiers hex du sha256>`) lorsque les clés sont actives.
- **Fenêtre fixe de 60 s** : clé Redis `oam:ratelimit:<callerId>:<windowStart>`.
- **Coût pondéré (`@RateLimitCost`)** :
  - **Coût 1** (défaut) : géocodage unitaire, places, tuiles, styles, directions, eta, map-matching, nearest, offline.
  - **Coût 5** : `/v1/matrix`, `/v1/isochrone`, `/v1/optimize`, `/v1/places/aggregate`.
  - **Coût 10** : `/v1/geocode/batch`, `/v1/geocode/reverse/batch`.
- **Repli en mémoire borné** : si Redis est indisponible (`incrementByWithTtl` retourne `null`), un `Map<string, MemoryBucket>` borné à **10 000 entrées** prend le relais en purgeant les fenêtres expirées puis les plus anciennes.
- **En-têtes HTTP émis** : `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` (timestamp Unix) et `Retry-After` en cas de `429`. Une limite à `0` (`OAM_RATE_LIMIT_PER_MINUTE=0` ou `rpm=0`) désactive le quota.

---

## 5. Cache Redis résilient (`src/redis/`)

L'architecture Redis repose sur 4 composants conçus pour **ne jamais bloquer l'API** :

| Fichier | Rôle et garanties |
| :--- | :--- |
| [`redis-client.factory.ts`](../../src/redis/redis-client.factory.ts) | `maxRetriesPerRequest: 1`, `enableOfflineQueue: false`, `connectTimeout: 2000`, `commandTimeout: 2000`, `lazyConnect: true`, abandon après 3 essais |
| [`redis-connection.ts`](../../src/redis/redis-connection.ts) | Connexion asynchrone au démarrage (`onModuleInit`) sans bloquer le boot de l'application ; fermeture gracieuse (`quit`) |
| [`redis.service.ts`](../../src/redis/redis.service.ts) | `get`, `getMany` (`MGET`), `set`, `del`, `getByPattern` (`SCAN`, jamais `KEYS *`), `delByPattern`/`delByPatterns` (un seul `SCAN` sur `commonPrefix` via [`redis-key-scan.ts`](../../src/redis/redis-key-scan.ts)), et **`remember(key, ttl, fn)`** (écriture cache en arrière-plan non bloquante) |
| [`redis-atomic.service.ts`](../../src/redis/redis-atomic.service.ts) | Pipeline `MULTI (INCRBY + EXPIRE NX)` pour les compteurs atomiques ; `SET NX EX` fail-closed pour verrous à usage unique |
| [`redis-geo.service.ts`](../../src/redis/redis-geo.service.ts) | Index spatial Redis (`GEOADD` / `GEOSEARCH BYBOX` / `ZRANGEBYSCORE` prune) prêt pour indexation temps réel |

Motifs d'invalidation groupée dans [`src/common/cache-keys.ts`](../../src/common/cache-keys.ts) : `oam:places:nearby:*`, `oam:places:search:*`, `oam:places:list:*`, `oam:places:map-pins:*` (préservant `oam:places:detail:*` dont le TTL est de 30 min). `PLACE_WRITE_CACHE_PATTERNS` (`oam:public:places:*`, `oam:public:geocode:*`) est effacé après chaque import, import Overture et écriture de Custom Places.

---

## 6. Conventions de coordonnées, Pagination, Validation & Catalogue des Erreurs

### Convention de coordonnées ([`coordinates.ts`](../../src/public-api/coordinates.ts), [`coordinate-parsing.ts`](../../src/public-api/coordinate-parsing.ts))
- **Entrée query URL** : toujours une chaîne unique **`latitude,longitude`** (ex. `at=12.6392,-8.0028`). Les `bbox` suivent l'ordre **`ouest,sud,est,nord`** (les bbox traversant l'antiméridien `west > east` sont explicitement rejetées).
- **Sortie JSON** : objet `{ latitude, longitude }` via `serializeLatLng`, sauf géométries RFC 7946 GeoJSON qui utilisent `[longitude, latitude]`.

### Pagination curseur ([`pagination.ts`](../../src/public-api/pagination.ts))
- Curseur opaque Base64URL `{ id, sort? }` (`DEFAULT_LIMIT = 20`, `MAX_LIMIT = 100`). Évite le coût quadratique de `OFFSET` et `COUNT(*) OVER()`. Un curseur malformé lève `400 INVALID_CURSOR`.

### Middleware `RequestIdMiddleware` ([`request-id.middleware.ts`](../../src/common/middleware/request-id.middleware.ts))
- Réutilise l'en-tête entrant `X-Request-Id` s'il fait entre 1 et 200 caractères, sinon génère `req_<uuid sans tirets>`, et le renvoie systématiquement dans l'en-tête HTTP et le corps JSON.

### Catalogue complet des codes d'erreur publics ([`public-error-code.ts`](../../src/public-api/public-error-code.ts))

Toutes les erreurs `/v1/*` ont la forme :
```json
{
  "error": {
    "code": "INVALID_COORDINATES",
    "message": "...",
    "field": "at",
    "docs": "https://github.com/openafricamaps/openafricamaps/blob/main/docs/errors.md#invalid_coordinates",
    "requestId": "req_..."
  }
}
```
(`PublicExceptionFilter` + `shapeException` garantissent qu'une erreur 500 non gérée ne divulgue jamais de détail interne au client tout en journalisant la stack avec le `requestId`.)

| HTTP | Code | Signification |
|---:| :--- | :--- |
| `400` | `MISSING_PARAMETER` | Paramètre obligatoire manquant |
| `400` | `INVALID_PARAMETER` | Valeur hors bornes, format ou enum invalide (aussi mappé depuis `BadRequest` NestJS) |
| `400` | `INVALID_COORDINATES` | Chaîne non `lat,lng` ou hors bornes WGS84 (`-90..90`, `-180..180`) |
| `400` | `INVALID_CURSOR` | Curseur de pagination illisible |
| `401` | `MISSING_API_KEY` | Clés activées et ni `Bearer` ni `?key=` fourni |
| `401` | `INVALID_API_KEY` | Clé fournie inconnue (ou `UnauthorizedException`) |
| `403` | `FORBIDDEN` | Scope manquant sur la clé ou `Origin`/`Referer` non autorisé |
| `403` | `COUNTRY_NOT_ENABLED` | Pays connu du catalogue mais pas au statut `READY` |
| `404` | `RESOURCE_NOT_FOUND` | Ressource introuvable (lieu, style, aire, pays, pack offline) |
| `422` | `NO_ROUTE_FOUND` | OSRM n'a pas trouvé de chemin entre les points |
| `422` | `LOCATION_NOT_COVERED` | Coordonnée hors de tous les pays actuellement `READY` |
| `429` | `RATE_LIMIT_EXCEEDED` | Quota 60 s dépassé (consulter `Retry-After`) |
| `500` | `INTERNAL_ERROR` | Erreur interne inattendue |
| `503` | `ROUTING_ENGINE_UNAVAILABLE` | OSRM injoignable ou graphe non encore construit |
| `503` | `GEOCODING_ENGINE_UNAVAILABLE` | Erreur du sous-moteur de géocodage |
| `503` | `TILES_NOT_READY` | Archive `basemap.pmtiles` pas encore construite |

*(La surface interne `/v1/admin/geo/*` utilise [`AllExceptionsFilter`](../../src/common/filters/all-exceptions.filter.ts), qui renvoie le format standard NestJS `{ statusCode, message, error, details?, path, timestamp }`.)*

---

[← 04. Modèle de Données & PostGIS](./04-modele-de-donnees-postgis.md) | [Accueil](./README.md) | [06. Géocodage, Recherche & Géographie →](./06-geocodage-recherche-et-geographie.md)
