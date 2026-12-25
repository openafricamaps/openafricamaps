# Plan d'évolution technique — OpenAfricaMaps

## Approche

Combler méthodiquement toutes les lacunes **100 % techniques** identifiées lors de l'audit SIG qui ne dépendent pas d'une masse critique d'utilisateurs terrain, tout en préservant l'empreinte **VPS Light (4 Go RAM)** et l'architecture actuelle (`NestJS` + `PostGIS` + `Redis` + `OSRM` + `PMTiles` + `@openafricamaps/sdk`). Chaque bloc est livrable, testable en conditions réelles sur Bamako/Dakar et déployable indépendamment.

---

## Scope

### Inclus (In)
- **Bloc A — Cœur Backend & Justesse SIG** : accélération `/v1/search` (`22 → > 250 req/s`), durées réelles sur `/v1/isochrone`, fuseau horaire dans `traffic-profile.ts`, concaténation complète sur `/v1/map-matching`, déduplication batch SQL Overture, re-customisation OSRM rapide (`REFRESH_TRAFFIC` `< 30 s`), repères pondérés + navigation par repères, et `POST /v1/places/aggregate`.
- **Bloc B — Recherche hors ligne** : export d'une base légère `search.sqlite` (FTS5 + R-Tree) dans `oam offline-pack` aux côtés de `tiles.pmtiles`.
- **Bloc C — Navigation GPS temps réel & recalcul automatique** : moteur client `NavigationSession` (projection sur route, ETA dynamique, détection hors-trajet, recalcul automatique, déclenchement vocal) dans `@openafricamaps/sdk` + validation sur simulateur GPS Bamako.
- **Bloc D — SDK Mobile Flutter** : package officiel `packages/sdk-flutter` (`openafricamaps_flutter`) intégrant client API, MapLibre Native, badge compact OAM, navigation GPS temps réel et recherche SQLite hors ligne.
- **Bloc E — Bâtiments interrogeables (opt-in par pays)** : importeur `Google Open Buildings` / `Overture Buildings` dans PostGIS + enrichissement optionnel de `/v1/geocode/reverse`.
- **Bloc F — Publication publique** : validation complète `ml + sn`, bascule dépôt GitHub + images GHCR en Public et release officielle.

### Exclus volontairement (Out — après adoption terrain)
- Trafic réellement temps réel par sondes GPS (*Floating Car Data*).
- Contributions communautaires, photos de lieux, avis et file de modération.
- Signalements routiers collaboratifs temps réel.
- Routage 100 % hors ligne embarqué sur téléphone (nécessiterait Valhalla + compilation C++/Rust native).

---

## Plan d'action (10 étapes atomiques)

### Bloc A — Performance, justesse SIG & avantage Afrique (Backend)
- [x] **1. Optimiser `/v1/search` et `/v1/places`** : ajouter une migration Prisma créant des index GIN `pg_trgm` sur `places.address` et la forme collée sans espaces de `geo_names.nameNormalized` ; ajouter un cache Redis court (`60 s`, invalidé post-import) dans [public-places.service.ts](src/public-api/public-places.service.ts) et trier `listPlacesByFilters` ([place-search.query.ts](src/public-api/places/place-search.query.ts)) par `similarity()` quand `q` est présent.
- [x] **2. Corriger les 4 défauts SIG/Routage relevés par l'audit** :
  - utiliser `resolveDurationSeconds(raw, meters, mode)` dans [osrm-isochrone.ts](src/public-api/routing/osrm/osrm-isochrone.ts) au lieu d'une vitesse plate ;
  - transmettre `Country.timezone` à `congestionMultiplier()` dans [osrm-route.ts](src/public-api/routing/osrm/osrm-route.ts) ;
  - fusionner tous les sous-segments `payload.matchings` dans [osrm-match.ts](src/public-api/routing/osrm/osrm-match.ts) ;
  - remplacer la boucle N+1 `hasNearbyOsmTwin` par une seule requête SQL batch dans [overture-places.engine.ts](src/geo-ops/engines/overture-places.engine.ts).
- [x] **3. Ajouter les repères intelligents, la navigation par repères, `Places Aggregate` et `REFRESH_TRAFFIC`** :
  - ajouter `prominenceScore` sur `Place` (migration + calcul à l'import) et retourner direction cardinale (`ST_Azimuth`) + `humanAddress` dans [reverse-geocode.sql.ts](src/public-api/geo/reverse-geocode.sql.ts) ;
  - enrichir les virages sans nom de rue dans [route-instructions-enrich.ts](src/public-api/routing/route-instructions-enrich.ts) et [instruction-phrases.ts](src/public-api/routing/instruction-phrases.ts) (*« Tournez à droite après Pharmacie X »*) ;
  - exposer `POST /v1/places/aggregate` dans [places.controller.ts](src/public-api/controllers/places.controller.ts) (comptages par polygone/rayon/catégorie) ;
  - ajouter un mode incrémental `osrm-customize` seul (`< 30 s`) sur [routing.pipeline.ts](src/geo-ops/pipeline/routing.pipeline.ts) pour `traffic-overrides.csv`.

> **Mesuré le 2026-12-24 (Mali, poste Windows, 20 requêtes simultanées)** : `/v1/search` à 506 req/s sur requêtes répétées, mais **61 à 81 req/s sur requêtes toutes différentes** (avant : 26 et 15). L'objectif de 200 n'est donc atteint que grâce au cache. `REFRESH_TRAFFIC` : **41 s par profil** (objectif 30 s), contre 3 min 50 s pour une reconstruction. RAM totale : 2,3 Go.

### Bloc B — Recherche hors ligne (`PMTiles` + `SQLite FTS5`)
- [x] **4. Enrichir `oam offline-pack` d'un index `search.sqlite` (FTS5 + R-Tree)** : étendre [offline-pack.builder.ts](src/geo-ops/offline/offline-pack.builder.ts), [offline-packs.service.ts](src/public-api/offline/offline-packs.service.ts) et [offline.controller.ts](src/public-api/controllers/offline.controller.ts) pour exporter les `localities`, `streets` et `places` de la `bbox` dans un fichier `<id>.search.sqlite` (checksum SHA-256 dans le manifeste + téléchargement HTTP Range `/v1/offline/packs/:id/search`).

### Bloc C — Navigation GPS temps réel & recalcul automatique (SDK TypeScript)
- [x] **5. Implémenter `NavigationSession` dans `@openafricamaps/sdk`** : créer `packages/sdk/src/navigation.ts` (pur TS, zéro dépendance) gérant suivi de position GPS (`updatePosition(lat, lng, heading, speed)`), projection sur la polyligne, distance restante / ETA dynamique, passage automatique d'une manœuvre à la suivante, callbacks d'annonces vocales (200 m / 50 m / manœuvre), détection hors-itinéraire (`> 45 m` sur fenêtre configurable) et **recalcul automatique** via `client.navigation(...)` avec cooldown anti-spam.
- [x] **6. Valider la navigation temps réel par tests unitaires et simulateur Bamako** : écrire une suite Jest de traces GPS simulées (trajet nominal + déviation volontaire → recalcul automatique + reprise) dans `src/sdk/navigation.spec.ts`, et ajouter un mode « Simuler livreur GPS » dans la démo Bamako pour vérifier visuellement le suivi et le recalcul.

### Bloc D — SDK Mobile Flutter (`packages/sdk-flutter`)
> Mis de côté pour l'instant (décision du 2026-12-24). À prévoir : le SQLite d'Android ne garantit pas FTS5, `sqflite` seul ne suffira pas.

- [ ] **7. Créer le package `packages/sdk-flutter` (`openafricamaps_flutter`)** :
  - client Dart typé (`OamClient`) couvrant géocodage, recherche, directions, navigation, isochrones, matrice et offline packs ;
  - composant carte prêt à l'emploi sur `maplibre_gl` avec injection de clé API et **badge compact OpenAfricaMaps + `/legal`** ;
  - portage de `OamNavigationSession` (connecté à `geolocator` + `flutter_tts` pour guidage vocal temps réel & recalcul automatique) ;
  - lecteur local `OamOfflineSearch` interrogeant `search.sqlite` (FTS5 + R-Tree) via `sqflite` sans connexion internet.

### Bloc E — Bâtiments interrogeables (opt-in par pays)
- [x] **8. (Retiré le 2026-12-24, voir `PLAN-SIMPLIFICATION.md`) Ajouter l'importeur opt-in de bâtiments (`Google Open Buildings` / `Overture Buildings`)** : créer la table PostGIS `buildings` (géométrie polygone, centroïde, surface m², `countryId`, `localityId`, index GiST), la commande CLI `oam import-buildings <code> --file <path>` (sans impacter le profil VPS Light par défaut), et un paramètre optionnel `?includeBuilding=true` sur `GET /v1/geocode/reverse` + `GET /v1/buildings` (requête par point / `bbox`).

### Validation & Lancement Public
- [ ] **9. Exécuter la batterie complète de validation** (passée le 2026-12-24 sur `bf048e4`, hors Flutter ; deux objectifs de charge restent ouverts) :
  - `pnpm lint`, `pnpm test`, `pnpm test:e2e`, `pnpm build`, `pnpm build:ops`, `pnpm build:sdk` ; → **OK** (408 tests, 5 e2e)
  - re-mesurer le benchmark de charge (vérifier `/v1/search` `> 200 req/s` et RAM `< 2,5 Go` sur Mali) ; → **partiel** : 409 à 548 req/s sur recherches répétées (cache), 82 à 90 req/s sur recherches toutes différentes (42 avant optimisation) ; RAM 2,4 Go au repos, 2,7 Go après la charge (hors worker)
  - valider `oam offline-pack bamako` (taille `.pmtiles` + `.search.sqlite` et recherche locale sans réseau) ; → **OK** (3,5 Mo + 2,1 Mo, recherche en moins de 4 ms)
  - valider `flutter analyze` / `flutter test` si Flutter SDK présent localement (sinon CI GitHub dédiée).
- [ ] **10. Couper la release publique officielle** : mettre à jour versions + [CHANGELOG.md](CHANGELOG.md), passer le dépôt `openafricamaps/openafricamaps` et les 2 packages GHCR (`api`, `worker`) en **Public**, ouvrir aussi `openafricamaps/brand` (logos), activer la protection de `main` + Private Vulnerability Reporting, poser le tag officiel et vérifier le workflow release complet + pull anonyme Docker.

---

## Questions ouvertes

1. **Stratégie de sortie publique** : publier **`v1.0.0` en Public dès la fin du Bloc A** puis livrer les Blocs B→E en `v1.1`, ou tout réaliser (Blocs A→E) en privé avant d'ouvrir en Public ?
2. **SDK Mobile (Bloc D)** : confirmer **Flutter** en priorité, ou **React Native** ?
