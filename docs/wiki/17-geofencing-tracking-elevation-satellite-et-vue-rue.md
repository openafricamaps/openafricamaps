[Accueil](./README.md) › [16. Tests, Qualité, Licences & Glossaire](./16-tests-qualite-licences-et-glossaire.md) › **17. Géofencing, Tracking, Élévation, Satellite & Vue Rue**

# 17 — Géofencing, Tracking Temps Réel, Élévation, Satellite & Vue Rue

> **Résumé rapide :** OpenAfricaMaps étend son cœur cartographique avec quatre capacités opérationnelles majeures : le **géofencing PostGIS + tracking flotte SSE & webhooks HMAC**, l'**API d'élévation & profils altimétriques DEM**, les **tuiles raster satellite & styles hybrides**, et l'intégration d'**imagerie de rue Panoramax / Mapillary**.

---

## 1. Géofencing & Tracking Flotte Temps Réel

Implémenté dans [`src/tracking/`](../../src/tracking) ([`TrackingModule`](../../src/tracking/tracking.module.ts)) et exposé sous les scopes **`tracking`** par [`PublicGeofencesController`](../../src/public-api/controllers/tracking/geofences.controller.ts) et [`PublicTrackingController`](../../src/public-api/controllers/tracking/tracking.controller.ts).

### Architecture de traitement d'un ping GPS

```mermaid
sequenceDiagram
  autonumber
  participant GPS as Balise / App Mobile
  participant API as PublicTrackingController
  participant TS as TrackingService
  participant PG as PostgreSQL PostGIS
  participant WH as WebhookDispatcherService
  participant SSE as Clients SSE /v1/tracking/stream

  GPS->>API: POST /v1/tracking/positions (1..100 points)
  API->>TS: recordPositions(items)
  TS->>PG: ST_Covers(geom, ST_MakePoint) via geofences_geom_gist
  TS->>TS: computeGeofenceTransitions (ENTER / EXIT / DWELL)
  TS->>PG: Upsert tracked_assets + INSERT asset_positions + geofence_events
  TS-->>SSE: Subject.next (position + geofence_event)
  TS-->>WH: dispatchAsync (si webhookUrl configure)
  WH->>WH: validateWebhookUrl (anti-SSRF) + X-OAM-Signature sha256
  API-->>GPS: 200 OK (insideGeofenceIds, events[])
```

### 1.1 API Géofences (`/v1/geofences`)

| Méthode & Route | Description | Détails clés |
|---|---|---|
| `GET /v1/geofences` | Liste les zones configurées | Filtres `active=true\|false`, `tag`, `bbox=west,south,east,north`, `limit` (`1..200`, défaut `100`) |
| `POST /v1/geofences` | Crée un polygone ou multipolygone | Normalise `Polygon` en `MultiPolygon`, ferme les anneaux non fermés (`geofence.geometry.ts`), calcule `areaSqm` et `centroid` via PostGIS |
| `GET /v1/geofences/check` | Vérifie quels géofences actifs contiennent `at=lat,lng` | Option `tags=tag1,tag2` ; retourne `id`, `externalId`, `name`, `tags`, `dwellSeconds` |
| `GET /v1/geofences/events` | Historique des déclenchements | Filtres `geofenceId`, `assetExternalId`, `eventType=ENTER\|EXIT\|DWELL`, `limit` (`1..200`, défaut `50`) et statut du webhook |
| `GET /v1/geofences/:id` | Lit un géofence par `id` ou `externalId` | Inclut la géométrie GeoJSON `MultiPolygon` complète |
| `PATCH /v1/geofences/:id` | Met à jour géométrie, seuil `dwellSeconds`, tags ou webhook | Revalide `webhookUrl` et géométrie |
| `DELETE /v1/geofences/:id` | Supprime un géofence | Suppression cascade des événements associés |

### 1.2 Ingestion & Suivi Flotte (`/v1/tracking`)

- **`POST /v1/tracking/positions`** (`@RateLimitCost(2)`) : ingère **1 à 100 positions** `{ externalId, name?, kind?, latitude, longitude, speedMps?, heading?, accuracyMeters?, metadata?, recordedAt? }`.
  - Met à jour `tracked_assets` (`location` `geography(Point,4326)` indexé GiST, `insideGeofenceIds`, `enteredAtMap`, `dwelledIds`).
  - Archive chaque point dans `asset_positions`.
  - Évalue la machine à états (`ENTER` à l'entrée, `EXIT` à la sortie, `DWELL` une fois que `occurredAt - enteredAt >= dwellSeconds * 1000` si `dwellSeconds > 0`).
- **`GET /v1/tracking/assets`** : liste les dernières positions de la flotte (`externalId`, `kind`, `insideGeofenceIds`, `limit` `1..200`).
- **`GET /v1/tracking/assets/:externalId/history`** : trace temporelle (`since`, `until` ISO-8601, `limit` `1..1000`, défaut `200`).
- **`GET /v1/tracking/stream`** (`@Sse('stream')`) : flux **Server-Sent Events** temps réel des positions et transitions (`assetExternalId`, `geofenceId` en filtre optionnel) avec battement de cœur automatique toutes les **`25 000 ms`**.

### 1.3 Sécurité Anti-SSRF & Webhooks HMAC (`geofence.geometry.ts`, `webhook-dispatcher.service.ts`)

1. **Validation SSRF (`validateWebhookUrl`)** : n'accepte que `http://` ou `https://` et rejette `localhost`, `*.localhost`, `*.local`, `*.internal`, IPv4 privées/link-local (`0.0.0.0/8`, `10.0.0.0/8`, `127.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12`, `192.168.0.0/16`, CGNAT `100.64.0.0/10`) et IPv6 locales (`::1`, `::`, `fe80:`, `fc*`, `fd*`), sauf si `OAM_ALLOW_LOCAL_WEBHOOKS=true` (développement local uniquement).
2. **Signature & Livraison (`WebhookDispatcherService`)** :
   - En-têtes HTTP : `Content-Type: application/json`, `X-OAM-Event: geofence.enter|exit|dwell`, `X-OAM-Delivery: <eventId>`.
   - Si `webhookSecret` est défini : `X-OAM-Signature: sha256=<hmac-sha256 hex>` calculé sur le corps JSON brut.
   - Timeout **`5 000 ms`** par tentative et **2 réessais** après `[500, 1500] ms` en cas d'erreur réseau, `429` ou `5xx`, avec persistance du statut (`DELIVERED` / `FAILED`), du code HTTP, du nombre de tentatives et de l'erreur sur `geofence_events`.

---

## 2. API d'Élévation & Profils de Dénivelé (DEM)

Implémentée dans [`src/public-api/elevation/`](../../src/public-api/elevation) et exposée par [`PublicElevationController`](../../src/public-api/controllers/elevation.controller.ts) sous le scope **`elevation`**. Utile pour les flottes poids lourds, vélos, engins miniers ou calculs énergétiques en relief africain (Fouta-Djalon, Atlas, Mont Cameroun, Hauts Plateaux éthiopiens).

```mermaid
flowchart LR
  Req["GET /v1/elevation ou POST /v1/elevation/profile"] --> Mode{"OAM_ELEVATION_PROVIDER"}
  Mode -- "local ou auto" --> Local["DEM local data/elevation/ PNG/WebP ou PMTiles"]
  Local -- "Absent si auto" --> Remote["Template HTTP OAM_ELEVATION_TILES_URL"]
  Remote -- "Absent si auto" --> OM["Repli Open-Meteo Elevation"]
  Mode -- "open-meteo" --> OM
  Local --> Decode["Décodage Terrarium + Interpolation bilinéaire + Redis 7j"]
  Remote --> Decode
```

### 2.1 Endpoints d'Élévation

| Endpoint | Paramètres & Limites | Réponse |
|---|---|---|
| `GET /v1/elevation` | `locations=lat,lng;lat,lng...` (**1 à 100 points**) | `{ data: [{ latitude, longitude, elevationMeters, source }], meta: { count, source } }` |
| `POST /v1/elevation/profile` | Coût **`@RateLimitCost(3)`** ; `path` (**2 à 500 sommets**) + `sampleDistanceMeters` (`5..50000`, défaut `100` m) échantillonné jusqu'à **250 points** | `points[]` (`distanceMeters`, `elevationMeters`) + `summary` (`minMeters`, `maxMeters`, `ascentMeters`, `descentMeters`, `totalDistanceMeters`, `maxSlopePercent`) |

### 2.2 Pipeline Terrarium & Stratégie de Cache (`terrarium.ts`, `elevation.service.ts`)

- **Formule Mapzen/AWS Terrarium** (`decodeTerrariumRgb`) : `(R * 256 + G + B / 256) - 32768` (mètres).
- **Précision sub-pixel** (`bilinearSample`) : interpolation bilinéaire entre les 4 pixels voisins après projection Web Mercator au zoom `OAM_ELEVATION_ZOOM` (défaut **`12`**, plage `0..15`).
- **Double cache** : LRU mémoire de **64 tuiles** décodées (`sharp(...).ensureAlpha().raw()`) et cache Redis par point arrondi à 4 décimales (`oam:dem:pt:<source>:<zoom>:<lat>:<lng>`, TTL **7 jours**).
- **Mode *air-gapped* souverain** : définir `OAM_OPEN_METEO_ELEVATION_URL=off` (ou `none`) pour garantir zéro appel réseau sortant lorsqu'un jeu DEM local `data/elevation/` est utilisé (`OAM_ELEVATION_PROVIDER=local` ou `auto`).

---

## 3. Imagerie Satellite & Fond de Carte Hybride

Le lecteur [`SatelliteReader`](../../src/public-api/maps/satellite.reader.ts) permet de servir une imagerie orthophoto / Sentinel-2 en tant que source autonome ou combinée avec les routes, frontières COD-AB et étiquettes vectorielles :

| Composant | Rôle & Configuration | Détails |
|---|---|---|
| **Archive locale** | `data/tiles/satellite/current/satellite.pmtiles` (ou dossier versionné) | Rechargement à chaud vérifié toutes les **15 s** ; détection automatique PNG / WebP / JPEG (`detectRasterContentType`) |
| **Fournisseur distant** | `OAM_SATELLITE_TILES_URL` | Template externe optionnel si l'imagerie n'est pas hébergée en PMTiles local ; sinon `OAM_SATELLITE_MAXZOOM=14` et `OAM_SATELLITE_ATTRIBUTION` |
| **Endpoint tuiles** | `GET /v1/tiles/satellite/:z/:x/:y` | Scope `tiles` ; supporte extensions `.png`, `.jpg`, `.jpeg`, `.webp` ; `Cache-Control: public, max-age=3600`, `ETag: "sat-<version>"`, `304`, `204` |
| **Styles MapLibre** | `GET /v1/maps/styles/satellite` & `GET /v1/maps/styles/hybrid` | Générés par `buildSatelliteStyle`, `buildHybridStyle` (fournisseur `oam`) et `buildProtomapsHybridStyle` (fournisseur `protomaps`), exposés dynamiquement par `GET /v1/maps/styles` quand le satellite est disponible |

---

## 4. Imagerie de Rue (`Panoramax` & `Mapillary`)

Implémentée dans [`StreetViewService`](../../src/public-api/street-view/street-view.service.ts) et exposée par [`PublicStreetViewController`](../../src/public-api/controllers/street-view.controller.ts) sous le scope **`imagery`** :

- **`GET /v1/street-view/nearby`** : recherche les prises de vue de terrain autour de `at=lat,lng` :
  - `radius` : rayon en mètres (`10..5000`, défaut **`100`** m).
  - `limit` : nombre maximal de clichés (`1..50`, défaut **`10`**).
  - `heading` : cap boussole optionnel (`0..360°`) ; départage par proximité angulaire les photos espacées de moins de 5 m.
  - `provider` : filtre explicite `panoramax` ou `mapillary`.
- **`GET /v1/street-view/images/:provider/:id`** (option `?collection=<id>`) : métadonnées complètes (`location`, `capturedAt`, `headingDegrees`, `isEquirectangular`, `thumbUrl`, `imageUrl`).
- **Configuration `OAM_STREET_VIEW_PROVIDER`** :
  - `panoramax` *(défaut)* : interroge l'API STAC libre [`OAM_PANORAMAX_URL`](../../.env.example#L131) (`https://api.panoramax.xyz/api` ou instance nationale/entreprise auto-hébergée, sans token requis).
  - `mapillary` : interroge `https://graph.mapillary.com` via `OAM_MAPILLARY_TOKEN`.
  - `auto` : combine Panoramax + Mapillary en parallèle (`Promise.allSettled`).
  - `off` : désactive l'intégration (renvoie `503`).
- **Cache Redis** : mise en cache des recherches de proximité pendant **600 s** (`oam:sv:near:...`).

---

[← 16. Tests, Qualité, Licences & Glossaire](./16-tests-qualite-licences-et-glossaire.md) | [Accueil](./README.md) | [18. Console Web & Portail Développeur →](./18-console-web-et-portail-developpeur.md)
