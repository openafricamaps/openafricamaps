[Accueil](./README.md) › [17. Géofencing, Tracking, Élévation, Satellite & Vue Rue](./17-geofencing-tracking-elevation-satellite-et-vue-rue.md) › **18. API Admin, Clés Dynamiques & Facturation**

# 18 — API d'Administration, Clés Dynamiques & Facturation (`src/console/`)

> **Résumé rapide :** Ce dépôt est **strictement backend (headless)** — aucune interface web ou console d'administration n'y est embarquée. Le module [`ConsoleModule`](../../src/console/console.module.ts) et la surface `geo-ops` fournissent l'ensemble des endpoints REST `/v1/admin/*` destinés à alimenter un projet frontend séparé (console d'administration, portail développeur ou CLI/automation).

---

## 1. Endpoints Admin Console & Clés ([`src/console/`](../../src/console))

Toutes les routes sous **`/v1/admin/console/*`** sont protégées par [`AdminTokenGuard`](../../src/common/guards/admin-token.guard.ts) (`Authorization: Bearer <OAM_ADMIN_TOKEN>` ou en-tête `X-Admin-Token`, *fail-closed* `503` si `OAM_ADMIN_TOKEN` est vide).

```mermaid
flowchart LR
  ExtUI["Frontend / Console externe (projet separe)"]
  CORS["CORS (src/bootstrap/cors.ts)"]
  AdminGuard["AdminTokenGuard (Bearer / X-Admin-Token)"]
  ConsoleCtrl["ConsoleController (/v1/admin/console/*)"]
  GeoCtrl["GeoOps Controllers (/v1/admin/geo/*)"]
  ApiKeysSvc["ApiKeysService (api_keys + api_key_usage_daily)"]
  OverviewSvc["ConsoleOverviewService"]
  GuardPub["ApiKeyGuard (/v1/* cache 15 s)"]

  ExtUI -- "GET, POST, PATCH, DELETE" --> CORS
  CORS --> AdminGuard
  AdminGuard --> ConsoleCtrl
  AdminGuard --> GeoCtrl
  ConsoleCtrl --> OverviewSvc
  ConsoleCtrl --> ApiKeysSvc
  ApiKeysSvc -. "invalidateCache()" .-> GuardPub
```

### 1.1 Routes exposées par [`ConsoleController`](../../src/console/console.controller.ts)

| Route | Rôle |
|---|---|
| `GET /v1/admin/console/overview` | Agrège KPIs 30 jours (`requests30d`, `units30d`, `errors30d`, `estimatedCostUsd30d`), comptages clés/pays/lieux/géofences/véhicules, jobs récents et matrice `PUBLIC_API_FEATURES` ([`ConsoleOverviewService`](../../src/console/console-overview.service.ts)) |
| `GET /v1/admin/console/keys` | Liste toutes les clés PostgreSQL (`api_keys`) avec usage du jour, stats 30 jours, quota inclus par plan et coût estimé |
| `POST /v1/admin/console/keys` | Crée une clé ; génère `oam_live_<36 hex>` (`SECRET`) ou `oam_pk_<36 hex>` (`PUBLIC`), retourne le secret **une seule fois** et ne persiste que le hash SHA-256 (`keyHash`) et les 14 premiers caractères (`prefix`) |
| `PATCH /v1/admin/console/keys/:id` | Met à jour `name`, `scopes`, `allowedOrigins`, `rpm`, `dailyQuota`, `ownerEmail`, `planName` et invalide le cache |
| `POST /v1/admin/console/keys/:id/rotate` | Régénère un secret neuf sur une clé active sans perdre son historique d'usage (`revokedAt` vérifié) |
| `DELETE /v1/admin/console/keys/:id` | Révoque immédiatement une clé (`revokedAt = now()`) |
| `GET /v1/admin/console/usage` | Série quotidienne et ventilation par domaine API (`?days=30&keyId=...`) |

### 1.2 Endpoints complémentaires `geo-ops` pour un frontend admin

En complément de `/v1/admin/console/*` et des routes d'import décrites au [Chapitre 11](./11-pipeline-import-geo-ops-et-catalogue-afrique.md), `geo-ops` expose :
- **`GET /v1/admin/geo/catalog`** ([`geo-countries.controller.ts`](../../src/geo-ops/controllers/geo-countries.controller.ts)) : fusionne le catalogue statique des 54 pays africains avec l'état PostgreSQL en base (`counts`, `activeJob`, `opsStatus`).
- **`GET /v1/admin/geo/places`** ([`geo-custom-places.controller.ts`](../../src/geo-ops/controllers/geo-custom-places.controller.ts)) : liste et filtre (`country`, `q`, `category`, `limit`) les lieux `CUSTOM`, en complément de `POST` et `DELETE /v1/admin/geo/places/:externalId`.

---

## 2. Intégration dans `ApiKeyGuard` & Calcul de Facturation ([`ApiKeysService`](../../src/console/api-keys.service.ts))

1. **Synchronisation temps réel (`getActiveKeys`)** : [`ApiKeyGuard`](../../src/public-api/guards/api-key.guard.ts) charge les clés non révoquées de `api_keys` via `ApiKeysService` (cache en mémoire de **15 s**, invalidé immédiatement à chaque création, modification, rotation ou révocation), compare les empreintes SHA-256 en temps constant (`timingSafeEqual`), vérifie les **10 scopes** (`tiles`, `styles`, `geocode`, `places`, `routing`, `transit`, `offline`, `elevation`, `imagery`, `tracking`), `allowedOrigins` et le `dailyQuota` éventuel (`429 RATE_LIMIT_EXCEEDED`).
2. **Suivi d'usage journalier (`api_key_usage_daily`)** : chaque requête autorisée incrémente de manière asynchrone (`recordUsageAsync`) les compteurs quotidiens UTC (`requests`, `units` pondérées par `@RateLimitCost`, `errors`, `routeCounts` JSONB).
3. **Forfaits & tarification estimative** :
   - `free` : **100 000** unités / 30j incluses ;
   - `starter` : **1 000 000** unités / 30j incluses ;
   - `pro` : **10 000 000** unités / 30j incluses ;
   - `enterprise` : **100 000 000** unités / 30j incluses ;
   - Dépassement valorisé selon **`OAM_PRICE_PER_1K_UNITS_USD`** (défaut **`0.50`** USD / 1 000 unités).

---

## 3. Connecter un Futur Projet Frontend Séparé

Lors de la création du projet frontend séparé (console admin, portail développeur ou tableau de bord flotte) :

- **CORS Backend ([`src/bootstrap/cors.ts`](../../src/bootstrap/cors.ts))** :
  - Méthodes autorisées : `GET`, `POST`, `PATCH`, `DELETE`, `OPTIONS` (`credentials: false`).
  - En-têtes autorisés : `Content-Type`, `Authorization`, `X-API-Key`, `X-Admin-Token`, `Accept`, `X-Requested-With`, `X-Request-Id`.
  - En production, définir **`CORS_ORIGIN`** (ex. `https://console.mondomaine.org`) pour restreindre les appels navigateur au domaine du frontend.
- **Authentification** :
  - Endpoints `/v1/admin/*` : transmettre `OAM_ADMIN_TOKEN` via `Authorization: Bearer <token>` ou `X-Admin-Token`.
  - Endpoints `/v1/*` (dont le flux temps réel SSE `/v1/tracking/stream` et les tuiles/styles MapLibre) : transmettre une clé publique (`oam_pk_*`) ou serveur (`oam_live_*`) via `Authorization: Bearer <clé>`, `X-API-Key` ou `?key=<clé>`.
- **Identité visuelle réutilisable** : les logos SVG/PNG/WebP, favicons et jetons CSS/Tailwind (`tokens.css`, `tailwind.theme.css`, `tailwind.preset.js`) sont prêts à l'emploi dans [`brand/`](../../brand).

---

[← 17. Géofencing, Tracking, Élévation, Satellite & Vue Rue](./17-geofencing-tracking-elevation-satellite-et-vue-rue.md) | [Accueil](./README.md)
