# Wiki Officiel — OpenAfricaMaps

> **Mapping Africa. Empowering developers.**
> Infrastructure géospatiale souveraine, libre et auto-hébergeable construite sur OpenStreetMap pour les **54 pays africains**.

Ce wiki documente **le backend OpenAfricaMaps v1.0 Self-Hosted Core de A à Z** — architecture, base de données PostgreSQL/PostGIS, pipeline d'importation, API publique REST `/v1`, routage OSRM calibré Afrique, tuiles vectorielles & cartes statiques SVG/PNG/WebP, packs offline PMTiles, API d'administration (`/v1/admin/*` prête pour un frontend séparé), CLI `oam`, SDK TypeScript, Swagger `/v1/docs`, identité de marque, déploiement production et conformité.

---

## Vue d'ensemble du système

OpenAfricaMaps fournit, à partir d'un simple code pays ISO (`ml`, `sn`, `ci`, `ke`, …), une alternative complète et souveraine aux API commerciales (Google Maps, Mapbox) sans aucune dépendance réseau tierce requise à l'exécution :

```mermaid
flowchart TD
  subgraph Clients["Clients & Consommateurs Externes"]
    ExtFrontend["Frontend / Console externe (projet separe)"]
    SDK["SDK TypeScript (@openafricamaps/sdk)"]
    MapLibre["MapLibre GL JS / Native"]
    Swagger["OpenAPI / Swagger (/v1/docs)"]
  end

  subgraph Edge["Edge & TLS (Production)"]
    Caddy["Caddy (HTTPS, HTTP/3, zstd/gzip, Cache-Control)"]
  end

  subgraph Runtime["API HTTP (NestJS 11 - AppModule)"]
    Guards["Middlewares & Guards (RequestId, ApiKeyGuard, RateLimit)"]
    PubApi["PublicApiModule (/v1/* : geocode, places, routing, maps, offline)"]
    AdminApi["GeoOps & Admin API (/v1/admin/geo/*, /v1/admin/console/*)"]
    Obs["Observabilité (/health, /metrics, JsonLogger)"]
    Assets["Assets statiques (/static/maps: polices Noto & sprites)"]
  end

  subgraph Data["Stockage & Moteurs Temps Réel"]
    PG["PostgreSQL 16 + PostGIS 3.4 (ltree, pg_trgm, unaccent)"]
    Redis["Redis 7 (Cache-aside, Rate Limit, Static Map)"]
    OSRM["Serveurs OSRM MLD (VPS Light: car, moto ; --profile full: +tricycle, truck, foot, bicycle)"]
    Files["Stockage ./data (tiles PMTiles, offline packs, osrm)"]
  end

  subgraph Worker["Worker & CLI (WorkerModule / oam)"]
    Runner["GeoJobRunner (SKIP LOCKED) & UpdateCheckService"]
    Tools["ToolRunner (osmium, osm2pgsql, osrm-*, planetiler, pmtiles)"]
  end

  subgraph Sources["Sources Externes (import uniquement)"]
    Geofabrik["Geofabrik (.osm.pbf - import)"]
    Boundaries["OCHA COD-AB & geoBoundaries (import)"]
    Protomaps["Protomaps World PMTiles (défaut VPS Light)"]
    Overture["Overture Maps Places (import optionnel)"]
  end

  ExtFrontend --> Caddy
  SDK --> Caddy
  MapLibre --> Caddy
  Swagger --> Caddy
  Caddy --> Guards
  Guards --> PubApi
  Guards --> AdminApi
  PubApi --> PG
  PubApi --> Redis
  PubApi --> OSRM
  PubApi --> Files
  AdminApi --> PG
  Runner --> PG
  Runner --> Tools
  Tools --> Files
  Tools --> PG
  Sources --> Runner
```

---

## Cartographie du Wiki (16 chapitres)

### 1. Onboarding & Démarrage
| Chapitre | Contenu | Public cible |
| :--- | :--- | :--- |
| [01 — Guide Principal](./01-onboarding-principal.md) | Insight architectural central (comparaison TS ↔ Python), diagramme en couches, compromis de design, ordre de lecture du codebase | Architectes, Tech Leads, Seniors |
| [02 — Parcours Zéro-à-Héros](./02-parcours-zero-a-heros.md) | Fondations NestJS/Prisma/PostGIS/OSRM/PMTiles/Plus Codes, flux de requêtes et d'imports de bout en bout, setup dev local et premier PR | Nouveaux développeurs, Contributeurs |
| [03 — Démarrage Rapide & Configuration](./03-demarrage-rapide-et-configuration.md) | `scripts/install.sh`, Docker Compose VPS Light, bootstrap HTTP/Worker et référence complète des variables `.env` | DevOps, Développeurs, Opérateurs |

### 2. Cœur Applicatif, Données & API Publique
| Chapitre | Contenu | Public cible |
| :--- | :--- | :--- |
| [04 — Modèle de Données & PostGIS](./04-modele-de-donnees-postgis.md) | 5 extensions PostgreSQL, modèles Prisma cœur géo, index GiST/GIN/ltree, fonctions SQL hors Prisma (`admin_area_tiles`, `immutable_unaccent`), `seed.ts` (18 catégories) | Développeurs Backend, DBA, SIG |
| [05 — Architecture API Publique & Sécurité](./05-architecture-api-publique-et-securite.md) | Chaîne Middleware → Guard → Interceptor → Filter, enveloppe & attributions ODbL/CC-BY-IGO, clés scopées (env, JSON & PostgreSQL, **6 scopes**), rate limiting pondéré, Redis résilient, catalogue complet des erreurs | Sécurité, Backend, Intégrateurs |
| [06 — Géocodage, Recherche & Géographie](./06-geocodage-recherche-et-geographie.md) | Endpoints `/countries`, `/areas`, `/localities`, `/geocode`, `/batch`, `/autocomplete`, `/reverse`, `/search`, normalisation FR/EN/AR/PT/SW, scoring, Plus Codes et cascade quartier/repère | Développeurs App & Backend |
| [07 — Lieux (POI), Overture, Custom Places & Horaires](./07-lieux-poi-overture-et-custom-places.md) | Endpoints `/places` & `/along-route`, évaluateur `opening_hours` (`isOpenNow`), classifieur OSM à 5 règles, import Overture Maps (dédup 50 m), CRUD Custom Places (BYO) | Backend, Data Engineers |
| [08 — Routage, Navigation & OSRM](./08-routage-navigation-osrm.md) | 8 endpoints (`/directions`, `/navigation`, `/eta`, `/matrix`, `/map-matching`, `/optimize`, `/nearest`, `/isochrone`), profils Lua Afrique (`car`, `moto` par défaut ; `tricycle`, `truck`, `foot`, `bicycle` en `--profile full`), instructions vocales 5 langues, congestion & `traffic-overrides.csv` | Backend, Logistique, Mobilité |
| [09 — Cartes, Tuiles, Statiques SVG/PNG/WebP & Offline](./09-cartes-tuiles-styles-statiques-et-offline.md) | Protomaps (défaut VPS Light) vs Planetiler (`oam`), `meta.json` & repli, `BasemapReader` PMTiles, `admin_area_tiles`, styles MapLibre, Static Maps SVG/PNG/WebP (`sharp`), polices Noto (22 plages) & sprites, packs offline | Frontend, Mobile, Cartographes |

### 3. Pipeline de Données (`geo-ops`) & Exploitation
| Chapitre | Contenu | Public cible |
| :--- | :--- | :--- |
| [11 — Pipeline d'Import (`geo-ops`) & Catalogue Afrique](./11-pipeline-import-geo-ops-et-catalogue-afrique.md) | 54 pays africains (14 conduite à gauche), catalogue datasets, cascade `COD-AB → geoBoundaries → OSM`, file `SKIP LOCKED`, Voronoi 2,5 km, nettoyage auto `osm_staging`, `ToolRunner`, scheduler cron, endpoints `/v1/admin/geo/*` | Data Engineers, Backend, Ops |
| [12 — CLI `oam`, `doctor` & Runbooks](./12-cli-oam-et-operations.md) | Commandes CLI `oam`, vérifications `oam doctor`, runbooks opérationnels complets (import, mise à jour, offline, Overture, incidents) | SRE, Ops, Administrateurs |

### 4. Écosystème, Production & Référence
| Chapitre | Contenu | Public cible |
| :--- | :--- | :--- |
| [13 — SDK `@openafricamaps/sdk` & Migration](./13-sdk-officiel-et-migration.md) | `OamClient` (retries, `OamApiError`), MapLibre helper, widgets DOM, adaptateurs `GoogleMapsAdapter` & `MapboxAdapter`, matrice de migration | Développeurs Web & Mobile |
| [14 — Swagger & Identité de Marque](./14-swagger-et-identite-de-marque.md) | Documentation OpenAPI interactive `/v1/docs`, charte graphique « Quartier / Latérite » (`#C4502A`, 3 thèmes, Readex Pro / Fira Sans / Fira Code, tokens, logos, store assets) | Designers, Frontend, DX |
| [15 — Déploiement Docker, Production, CDN & Observabilité](./15-deploiement-docker-observabilite-et-ci.md) | `Dockerfile`, `worker.Dockerfile`, `osmium.Dockerfile`, Compose VPS Light & prod, Caddy TLS/HTTP3, règles CDN Byte-Range, dimensionnement, `/metrics` Prometheus, `JsonLoggerService`, CI/CD GitHub Actions | DevOps, SRE, Infra |
| [16 — Tests, Qualité, Licences & Glossaire A–Z](./16-tests-qualite-licences-et-glossaire.md) | Suites unitaires + E2E Supertest, config TS/ESLint/Prettier, licences Apache-2.0 / ODbL / CC-BY-IGO / OFL, sécurité, annexe arborescence et glossaire | Tous profils |
| [18 — API Admin, Clés Dynamiques & Usage](./18-api-admin-cles-et-usage.md) | Module backend `ConsoleModule` (`/v1/admin/console/*`), gestion dynamique des clés PostgreSQL (`oam_live_*` / `oam_pk_*`), suivi d'usage agrégé, et intégration avec un projet frontend séparé | Admins, Backend, Développeurs |

---

## Parcours de lecture recommandés par profil

- **Je veux intégrer l'API dans mon app web ou mobile** :
  [03 — Démarrage](./03-demarrage-rapide-et-configuration.md) → [05 — API & Sécurité](./05-architecture-api-publique-et-securite.md) → [13 — SDK & Migration](./13-sdk-officiel-et-migration.md).
- **Je veux déployer et exploiter OpenAfricaMaps en production** :
  [03 — Démarrage & Env](./03-demarrage-rapide-et-configuration.md) → [18 — API Admin & Clés](./18-api-admin-cles-et-usage.md) → [12 — CLI & Runbooks](./12-cli-oam-et-operations.md) → [15 — Production, Caddy & Observabilité](./15-deploiement-docker-observabilite-et-ci.md).
- **Je veux comprendre le code et contribuer** :
  [01 — Guide Principal](./01-onboarding-principal.md) → [02 — Parcours Zéro-à-Héros](./02-parcours-zero-a-heros.md) → [04 — PostGIS & Prisma](./04-modele-de-donnees-postgis.md) → [11 — Pipeline geo-ops](./11-pipeline-import-geo-ops-et-catalogue-afrique.md) → [16 — Tests & Référence](./16-tests-qualite-licences-et-glossaire.md).

---

## Autres documents du dépôt

- [Référence rapide des codes d'erreur](../errors.md)
- [Guide rapide de migration Google Maps / Mapbox](../migration-from-google-mapbox.md)
- [Guide déploiement TLS & CDN](../deployment-cdn.md)
- [README du SDK officiel](../../packages/sdk/README.md)
- [README principal du projet](../../README.md)
