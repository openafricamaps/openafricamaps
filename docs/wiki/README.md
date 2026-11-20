# Wiki Officiel — OpenAfricaMaps

> **Mapping Africa. Empowering developers.**
> Infrastructure géospatiale souveraine, libre et auto-hébergeable construite sur OpenStreetMap pour les **54 pays africains**.

Ce wiki documente **l'intégralité du projet OpenAfricaMaps de A à Z** — architecture, base de données PostgreSQL/PostGIS, pipeline d'importation, API publique REST `/v1`, routage OSRM/Valhalla, tuiles vectorielles/satellite & cartes statiques SVG/PNG/WebP, élévation DEM, vue rue Panoramax/Mapillary, géofencing & tracking SSE, transport collectif GTFS, Console Web Next.js, CLI `oam`, SDK TypeScript, Playground interactif, identité de marque, déploiement production et conformité.

---

## Vue d'ensemble du système

OpenAfricaMaps fournit, à partir d'un simple code pays ISO (`ml`, `sn`, `ci`, `ke`, …), une alternative complète et souveraine aux API commerciales (Google Maps, Mapbox) sans aucune dépendance réseau tierce requise à l'exécution :

```mermaid
flowchart TD
  subgraph Clients["Clients & Outils Dev"]
    Console["Console Web Next.js (apps/console :3001)"]
    SDK["SDK TypeScript (@openafricamaps/sdk)"]
    MapLibre["MapLibre GL JS / Native"]
    Playground["Playground /playground & Swagger /v1/docs"]
  end

  subgraph Edge["Edge & TLS (Production)"]
    Caddy["Caddy (HTTPS, HTTP/3, zstd/gzip, Cache-Control)"]
  end

  subgraph Runtime["API HTTP (NestJS 11 - AppModule)"]
    Guards["Middlewares & Guards (RequestId, ApiKeyGuard, RateLimit)"]
    PubApi["PublicApiModule (/v1/* : geocode, routing, elevation, street-view, tracking)"]
    AdminApi["GeoOps & Console Admin (/v1/admin/geo/*, /v1/admin/console/*)"]
    Obs["Observabilité (/health, /metrics, JsonLogger)"]
    Assets["Assets statiques (/static/maps: polices Noto & sprites)"]
  end

  subgraph Data["Stockage & Moteurs Temps Réel"]
    PG["PostgreSQL 16 + PostGIS 3.4 (ltree, pg_trgm, unaccent)"]
    Redis["Redis 7 (Cache-aside, Rate Limit, DEM, Static Map)"]
    OSRM["6 serveurs OSRM MLD (car, moto, tricycle, truck, foot, bicycle)"]
    Valhalla["Valhalla Sidecar (optionnel, profil Docker valhalla)"]
    Files["Stockage ./data (tiles PMTiles, satellite, elevation DEM, offline packs, osrm)"]
  end

  subgraph Worker["Worker & CLI (WorkerModule / oam)"]
    Runner["GeoJobRunner (SKIP LOCKED) & UpdateCheckService"]
    Tools["ToolRunner (osmium, osm2pgsql, osrm-*, planetiler, pmtiles)"]
  end

  subgraph Sources["Sources Externes"]
    Geofabrik["Geofabrik (.osm.pbf - import)"]
    Boundaries["OCHA COD-AB & geoBoundaries (import)"]
    Protomaps["Protomaps World PMTiles (optionnel)"]
    Overture["Overture Maps Places & Archives GTFS (import)"]
    ImageryUp["Panoramax / Mapillary / Open-Meteo (optionnels runtime)"]
  end

  Console --> Caddy
  SDK --> Caddy
  MapLibre --> Caddy
  Playground --> Caddy
  Caddy --> Guards
  Guards --> PubApi
  Guards --> AdminApi
  PubApi --> PG
  PubApi --> Redis
  PubApi --> OSRM
  PubApi --> Valhalla
  PubApi --> Files
  PubApi -.-> ImageryUp
  AdminApi --> PG
  Runner --> PG
  Runner --> Tools
  Tools --> Files
  Tools --> PG
  Sources --> Runner
```

---

## Cartographie du Wiki (18 chapitres)

### 1. Onboarding & Démarrage
| Chapitre | Contenu | Public cible |
| :--- | :--- | :--- |
| [01 — Guide Principal](./01-onboarding-principal.md) | Insight architectural central (comparaison TS ↔ Python), diagramme en couches, 10 compromis de design, ordre de lecture du codebase | Architectes, Tech Leads, Seniors |
| [02 — Parcours Zéro-à-Héros](./02-parcours-zero-a-heros.md) | Fondations NestJS/Prisma/PostGIS/OSRM/PMTiles/GTFS/Plus Codes, flux de requêtes et d'imports de bout en bout, setup dev local et premier PR | Nouveaux développeurs, Contributeurs |
| [03 — Démarrage Rapide & Configuration](./03-demarrage-rapide-et-configuration.md) | `scripts/install.sh`, Docker Compose, bootstrap HTTP/Worker et référence complète de toutes les variables `.env` | DevOps, Développeurs, Opérateurs |

### 2. Cœur Applicatif, Données & API Publique
| Chapitre | Contenu | Public cible |
| :--- | :--- | :--- |
| [04 — Modèle de Données & PostGIS](./04-modele-de-donnees-postgis.md) | 5 extensions PostgreSQL, diagramme ER des **21 modèles Prisma**, index GiST/GIN/ltree, fonctions SQL hors Prisma (`admin_area_tiles`, `immutable_unaccent`), `seed.ts` (18 catégories) | Développeurs Backend, DBA, SIG |
| [05 — Architecture API Publique & Sécurité](./05-architecture-api-publique-et-securite.md) | Chaîne Middleware → Guard → Interceptor → Filter, enveloppe & attributions ODbL/CC-BY-IGO, clés scopées (env, JSON & PostgreSQL, **10 scopes**), rate limiting pondéré, Redis résilient, catalogue complet des erreurs | Sécurité, Backend, Intégrateurs |
| [06 — Géocodage, Recherche & Géographie](./06-geocodage-recherche-et-geographie.md) | Endpoints `/countries`, `/areas`, `/localities`, `/geocode`, `/batch`, `/autocomplete`, `/reverse`, `/search`, normalisation FR/EN/AR/PT/SW, scoring, Plus Codes et cascade quartier/repère | Développeurs App & Backend |
| [07 — Lieux (POI), Overture, Custom Places & Horaires](./07-lieux-poi-overture-et-custom-places.md) | Endpoints `/places` & `/along-route`, évaluateur `opening_hours` (`isOpenNow`), classifieur OSM à 5 règles, import Overture Maps (dédup 50 m), CRUD Custom Places (BYO) | Backend, Data Engineers |
| [08 — Routage, Navigation, OSRM & Valhalla](./08-routage-navigation-osrm-valhalla.md) | 8 endpoints (`/directions`, `/navigation`, `/eta`, `/matrix`, `/map-matching`, `/optimize`, `/nearest`, `/isochrone`), 6 profils Lua Afrique, Valhalla, instructions vocales 5 langues, congestion & `traffic-overrides.csv`, sharding & standby 5010 | Backend, Logistique, Mobilité |
| [09 — Cartes, Tuiles, Statiques SVG/PNG/WebP & Offline](./09-cartes-tuiles-styles-statiques-et-offline.md) | Planetiler (`oam`) vs Protomaps, `meta.json` & repli, `BasemapReader` & `SatelliteReader` PMTiles, `admin_area_tiles`, styles MapLibre (`satellite`/`hybrid`), Static Maps SVG/PNG/WebP (`sharp`), polices Noto (22 plages) & sprites, packs offline | Frontend, Mobile, Cartographes |
| [10 — Transport Collectif (GTFS)](./10-transport-public-gtfs.md) | Modèles GTFS, parseur ZIP/CSV zéro-dépendance, importateur `oam import-gtfs`, planificateur direct + 1 correspondance (`/transit/stops`, `/routes`, `/plan`) | Mobilité urbaine, Backend |
| [17 — Géofencing, Tracking, Élévation, Satellite & Vue Rue](./17-geofencing-tracking-elevation-satellite-et-vue-rue.md) | Géofences PostGIS + webhooks HMAC anti-SSRF, suivi flotte SSE `/v1/tracking/stream`, API DEM Terrarium/Open-Meteo (`/elevation`, `/profile`), tuiles satellite + styles hybrides, vue rue Panoramax & Mapillary | Logistique, Mobilité, SIG |

### 3. Pipeline de Données (`geo-ops`) & Exploitation
| Chapitre | Contenu | Public cible |
| :--- | :--- | :--- |
| [11 — Pipeline d'Import (`geo-ops`) & Catalogue Afrique](./11-pipeline-import-geo-ops-et-catalogue-afrique.md) | 54 pays africains (14 conduite à gauche), catalogue datasets, cascade `COD-AB → geoBoundaries → OSM`, file `SKIP LOCKED`, Voronoi 2,5 km, `ToolRunner`, scheduler cron, endpoints `/v1/admin/geo/*` | Data Engineers, Backend, Ops |
| [12 — CLI `oam`, `doctor` & Runbooks](./12-cli-oam-et-operations.md) | 16 commandes CLI `oam`, 9 vérifications `oam doctor`, runbooks opérationnels complets (import, mise à jour, sharding, Valhalla, offline, Overture, GTFS, incidents) | SRE, Ops, Administrateurs |

### 4. Écosystème, Extensions Web, Production & Référence
| Chapitre | Contenu | Public cible |
| :--- | :--- | :--- |
| [13 — SDK `@openafricamaps/sdk` & Migration](./13-sdk-officiel-et-migration.md) | `OamClient` (**47 méthodes**, retries, `OamApiError`), MapLibre helper, widgets DOM, adaptateurs `GoogleMapsAdapter` & `MapboxAdapter`, matrice de migration | Développeurs Web & Mobile |
| [14 — Playground, Swagger & Identité de Marque](./14-playground-et-identite-de-marque.md) | Explorer interactif `/playground` (**10 onglets** + lien Console), Swagger `/v1/docs`, charte graphique « Quartier / Latérite » (`#C4502A`, 3 thèmes, Readex Pro / Fira Sans / Fira Code, tokens, logos, store assets) | Designers, Frontend, DX |
| [15 — Déploiement Docker, Production, CDN & Observabilité](./15-deploiement-docker-observabilite-et-ci.md) | `Dockerfile`, `worker.Dockerfile`, `console.Dockerfile`, `osmium.Dockerfile`, Compose dev & prod, Caddy TLS/HTTP3, règles CDN Byte-Range, dimensionnement, `/metrics` Prometheus, `JsonLoggerService`, CI/CD GitHub Actions | DevOps, SRE, Infra |
| [16 — Tests, Qualité, Licences & Glossaire A–Z](./16-tests-qualite-licences-et-glossaire.md) | **40 suites unitaires (282 tests)** + E2E Supertest, config TS/ESLint/Prettier, licences Apache-2.0 / ODbL / CC-BY-IGO / OFL, sécurité, annexe arborescence complète et glossaire de 60+ termes | Tous profils |
| [18 — Console Web & Portail Développeur](./18-console-web-et-portail-developpeur.md) | Interface Next.js 16 / React 19 / Tailwind v4 (`apps/console/`) : 6 pages (KPI, Clés & Billing, 54 Pays, Custom Places sur carte, Géofences SSE, Explorateur), `ConsoleModule` backend & Docker `:3001` | Admins, Product, Développeurs |

---

## Parcours de lecture recommandés par profil

- **Je veux intégrer l'API dans mon app web ou mobile** :
  [03 — Démarrage](./03-demarrage-rapide-et-configuration.md) → [05 — API & Sécurité](./05-architecture-api-publique-et-securite.md) → [13 — SDK & Migration](./13-sdk-officiel-et-migration.md) → [17 — Géofencing, Élévation, Satellite & Vue Rue](./17-geofencing-tracking-elevation-satellite-et-vue-rue.md).
- **Je veux déployer et exploiter OpenAfricaMaps en production** :
  [03 — Démarrage & Env](./03-demarrage-rapide-et-configuration.md) → [18 — Console Web & Portail Développeur](./18-console-web-et-portail-developpeur.md) → [12 — CLI & Runbooks](./12-cli-oam-et-operations.md) → [15 — Production, Caddy & Observabilité](./15-deploiement-docker-observabilite-et-ci.md).
- **Je veux comprendre le code et contribuer** :
  [01 — Guide Principal](./01-onboarding-principal.md) → [02 — Parcours Zéro-à-Héros](./02-parcours-zero-a-heros.md) → [04 — PostGIS & Prisma](./04-modele-de-donnees-postgis.md) → [11 — Pipeline geo-ops](./11-pipeline-import-geo-ops-et-catalogue-afrique.md) → [16 — Tests & Référence](./16-tests-qualite-licences-et-glossaire.md).

---

## Autres documents du dépôt

- [Référence rapide des codes d'erreur](../errors.md)
- [Guide rapide de migration Google Maps / Mapbox](../migration-from-google-mapbox.md)
- [Guide déploiement TLS & CDN](../deployment-cdn.md)
- [README du SDK officiel](../../packages/sdk/README.md)
- [README principal du projet](../../README.md)
