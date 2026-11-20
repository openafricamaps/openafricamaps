[Accueil](./README.md) › [12. CLI oam, Doctor & Runbooks](./12-cli-oam-et-operations.md) › **13. SDK Officiel `@openafricamaps/sdk` & Migration**

# 13. SDK Officiel `@openafricamaps/sdk` & Migration

> **Résumé rapide :** Le workspace [packages/sdk](../../packages/sdk) fournit un SDK TypeScript **zéro dépendance** (`@openafricamaps/sdk`, v`0.2.0`, licence Apache-2.0) regroupant `OamClient` (**47 méthodes** typées avec retry/backoff automatique et parsing `OamApiError`), un helper MapLibre GL JS (`createMapLibreOptions`), deux widgets DOM (`createAddressAutocomplete`, `renderPlacesList`) ainsi que deux adaptateurs *drop-in* (`GoogleMapsAdapter` et `MapboxAdapter`) pour migrer sans réécriture immédiate.

---

## 1. Architecture & Configuration du Package

Le package vit dans [packages/sdk/](../../packages/sdk) (déclaré comme workspace pnpm dans [pnpm-workspace.yaml](../../pnpm-workspace.yaml)) :

- **Manifeste** ([packages/sdk/package.json](../../packages/sdk/package.json)) :
  - `name` : `@openafricamaps/sdk`, `version` : `0.2.0`, `license` : `Apache-2.0`
  - **Zéro `dependencies`** : repose uniquement sur `fetch`, `AbortController`, `URLSearchParams` et le DOM standard (`engines.node >= 18`).
  - Point d'entrée compilé : `./dist/index.js` et déclarations `./dist/index.d.ts` via `pnpm build:sdk` (`tsc -p tsconfig.json`).
- **Compilation** ([packages/sdk/tsconfig.json](../../packages/sdk/tsconfig.json)) : `target: "ES2022"`, `module: "commonjs"`, `lib: ["ES2022", "DOM"]`, `strict: true`, `declaration: true`.
- **Exports publics** ([packages/sdk/src/index.ts](../../packages/sdk/src/index.ts#L1-L14)) :
  - Client & erreurs : `OamClient`, `formatCoordinate`, `OamClientOptions`, `OamApiError`
  - MapLibre & Widgets UI : `createMapLibreOptions`, `MapLibreInitOptions`, `createAddressAutocomplete`, `renderPlacesList`, `AutocompleteWidgetOptions`
  - Adaptateurs de migration : `GoogleMapsAdapter`, `MapboxAdapter`
  - Contrats TypeScript : réexportation complète de [packages/sdk/src/types.ts](../../packages/sdk/src/types.ts)

```mermaid
flowchart LR
  App["Application Web ou Node.js (>= 18)"]
  Native["OamClient (47 methodes + retry)"]
  GAdapter["GoogleMapsAdapter (Google Shapes)"]
  MAdapter["MapboxAdapter (GeoJSON + LngLat)"]
  MapLibre["createMapLibreOptions (MapLibre GL)"]
  Widgets["Widgets DOM (Autocomplete + Places)"]
  API["API Publique OpenAfricaMaps (/v1)"]

  App --> Native
  App --> GAdapter
  App --> MAdapter
  App --> MapLibre
  App --> Widgets
  GAdapter --> Native
  MAdapter --> Native
  Native -- "Authorization: Bearer + Retry 429/503" --> API
  MapLibre -- "styleUrl + pmtilesUrl" --> API
```

---

## 2. Client Principal `OamClient`

Implémenté dans [packages/sdk/src/client.ts](../../packages/sdk/src/client.ts) et typé via [packages/sdk/src/types.ts](../../packages/sdk/src/types.ts).

### 2.1 Initialisation, Normalisation d'URL & Retry Résilient

- **Options (`OamClientOptions`)** :
  - `baseUrl` : normalisé automatiquement en ajoutant `/v1` s'il n'est pas déjà présent.
  - Clé API transmise dans l'en-tête HTTP `Authorization: Bearer <clé>`.
  - `timeoutMs` : délai d'expiration par requête, par défaut **15 000 ms** (`15_000`).
  - `maxRetries` : nombre maximal de tentatives supplémentaires, par défaut **2**.
- **Politique de réessai sur `429` (Rate Limit) et `503` (Service Unavailable)** :
  - Si la réponse contient un en-tête `Retry-After`, le client respecte cette durée en la plafonnant à **10 000 ms** (`10_000`).
  - Sinon, il applique un *backoff* exponentiel de **`200 * 2 ** attempt` millisecondes**.
- **Gestion des erreurs (`OamApiError`)** ([packages/sdk/src/errors.ts](../../packages/sdk/src/errors.ts#L1-L12)) :
  - Hérite de `Error` (`this.name = 'OamApiError'`).
  - Expose `code` (string, ex. `INVALID_COORDINATE`, `RATE_LIMIT_EXCEEDED`), `message`, `status` (code HTTP), `field` (optionnel) et `requestId` (optionnel).
- **Helper `formatCoordinate(input: CoordinateInput)`** :
  - Accepte un objet `{ latitude, longitude }` (`LatLng`), un tuple `readonly [number, number]` ou une chaîne `"lat,lng"` déjà formatée.

### 2.2 Inventaire Complet des 47 Méthodes de `OamClient`

| Domaine | Méthodes `OamClient` | Endpoints `/v1` correspondants |
|---|---|---|
| **Géocodage & Recherche** (6) | `geocode`, `geocodeBatch`, `autocomplete`, `reverse`, `reverseBatch`, `search` | `/v1/geocode`, `/v1/geocode/batch`, `/v1/geocode/autocomplete`, `/v1/geocode/reverse`, `/v1/geocode/reverse/batch`, `/v1/search` |
| **Lieux / POI** (4) | `places`, `place`, `categories`, `placesAlongRoute` | `/v1/places`, `/v1/places/:id`, `/v1/places/categories`, `/v1/places/along-route` |
| **Géographie Administrative** (4) | `countries`, `country`, `areas`, `localities` | `/v1/countries`, `/v1/countries/:iso2`, `/v1/countries/:iso2/areas`, `/v1/localities` |
| **Routage & Navigation** (8) | `directions`, `navigation`, `eta`, `matrix`, `mapMatching`, `optimize`, `nearest`, `isochrone` | `/v1/directions`, `/v1/navigation`, `/v1/eta`, `/v1/matrix`, `/v1/map-matching`, `/v1/optimize`, `/v1/nearest`, `/v1/isochrone` |
| **Cartes, Styles & Tuiles** (5) | `mapStyles`, `mapMetadata`, `styleUrl`, `staticMapUrl` (`format`, `scale`, `quality`), `pmtilesUrl` | `/v1/maps/styles`, `/v1/maps/metadata`, `/v1/maps/styles/:id`, `/v1/maps/static`, `/v1/tiles/basemap.pmtiles` |
| **Hors-ligne & Capacités** (3) | `offlinePacks`, `offlinePackDownloadUrl`, `capabilities` | `/v1/offline/packs`, `/v1/offline/packs/:id/download`, `/v1/capabilities` |
| **Transport Public GTFS** (3) | `transitStops`, `transitRoutes`, `transitPlan` | `/v1/transit/stops`, `/v1/transit/routes`, `/v1/transit/plan` |
| **Élévation & Vue Rue** (4) | `elevation`, `elevationProfile`, `streetViewNearby`, `streetViewImage` | `/v1/elevation`, `/v1/elevation/profile`, `/v1/street-view/nearby`, `/v1/street-view/images/:provider/:id` |
| **Géofencing & Tracking Flotte** (10) | `geofences`, `createGeofence`, `updateGeofence`, `deleteGeofence`, `checkGeofence`, `geofenceEvents`, `recordPositions`, `trackedAssets`, `assetHistory`, `trackingStreamUrl` | `/v1/geofences*`, `/v1/tracking/positions`, `/v1/tracking/assets*`, `/v1/tracking/stream` |

> [!TIP]
> `styleUrl`, `staticMapUrl` (avec `format: 'svg' | 'png' | 'webp'`, `scale: 1 | 2`, `quality`), `pmtilesUrl`, `offlinePackDownloadUrl` et `trackingStreamUrl` sont des constructeurs d'URL synchrones prêts pour MapLibre GL, `<img>`, un téléchargeur client ou `EventSource`. Le transport interne gère désormais `GET`, `POST`, `PATCH` et `DELETE`.

### 2.3 Contrats de Données Exportés ([packages/sdk/src/types.ts](../../packages/sdk/src/types.ts))

Les interfaces principales exportées par `@openafricamaps/sdk` couvrent :
- **Génériques & Coordonnées** : `LatLng`, `CoordinateInput`, `OamEnvelope<T>` (`{ data: T; meta?: Record<string, unknown> }`), `TransportMode` (`'driving' | 'motorcycle' | 'tricycle' | 'truck' | 'walking' | 'cycling'`), `AvoidFeature` (`'tolls' | 'ferries' | 'highways' | 'unpaved'`), `StaticMapFormat` (`'svg' | 'png' | 'webp'`).
- **Géocodage & Lieux** : `PlusCodePair` (`global`, `local?`), `GeocodeResultItem` (`source: 'local' | 'osm' | 'plus_code'`, `matchedSubstrings?`, `bbox?`), `ReverseGeocodeResult` (`resolution: 'POLYGON' | 'VORONOI' | 'NEAREST'`, `country`, `areas`, `locality`, `landmark`), `PlaceItem`.
- **Routage** : `DirectionsResult`, `Route`, `RouteLeg`, `RouteManeuver` (`type`, `modifier?`, `exit?`, `streetName`, `instruction?`, `voiceInstruction?`), `EtaResult`, `MatrixResult`, `MapMatchResult`, `OptimizeResult`, `NearestResult`, `IsochroneResult`.
- **Cartes, Offline & Transit** : `MapStyleDescriptor`, `OfflinePack`, `TransitStop`, `TransitRoute`, `TransitItinerary`.
- **Élévation, Vue Rue, Géofencing & Tracking** : `ElevationPoint`, `ElevationProfile`, `StreetViewImage`, `GeofenceGeometry`, `GeofenceItem`, `GeofenceMatch`, `GeofenceEventItem`, `TrackedAssetItem`, `AssetHistoryResult`.

---

## 3. Intégration MapLibre & Widgets UI DOM

### 3.1 Helper MapLibre ([packages/sdk/src/maplibre.ts](../../packages/sdk/src/maplibre.ts))

`createMapLibreOptions(options: MapLibreInitOptions)` génère l'objet de configuration compatible avec le constructeur de carte MapLibre GL JS (style vectoriel OpenAfricaMaps et gestion des en-têtes d'authentification / transformation des requêtes vers l'API).

### 3.2 Widgets DOM Zéro-Framework ([packages/sdk/src/widgets.ts](../../packages/sdk/src/widgets.ts))

Deux briques prêtes à l'emploi pour les pages web ou tableaux de bord légers sans React/Vue :
- **`createAddressAutocomplete(options: AutocompleteWidgetOptions)`** : branche un champ `<input>` HTML sur `OamClient.autocomplete(...)` (avec gestion des suggestions, sélection utilisateur et nettoyage des écouteurs).
- **`renderPlacesList(...)`** : génère un rendu HTML structuré d'une liste de `PlaceItem` (nom, catégorie, adresse, distance, état d'ouverture).

---

## 4. Adaptateurs *Drop-In* & Guide de Migration

Pour réduire le coût d'adoption sur des bases de code existantes, le SDK embarque deux adaptateurs traduisant les formats Google Maps et Mapbox vers `OamClient`.

### 4.1 `GoogleMapsAdapter` ([packages/sdk/src/adapters/google-maps.ts](../../packages/sdk/src/adapters/google-maps.ts#L7-L174))

Accepte `{ lat, lng }` (format Google) ou `CoordinateInput` et convertit automatiquement via le helper interne `toCoord`.

| Méthode `GoogleMapsAdapter` | Appel `OamClient` sous-jacent | Format de retour simulé |
|---|---|---|
| `geocode({ address, region?, language? })` | `client.geocode({ q, country, lang })` | `{ status: 'OK' \| 'ZERO_RESULTS', results: [{ formatted_address, geometry: { location: { lat, lng } }, plus_code?: { global_code, compound_code } }] }` |
| `reverseGeocode({ latlng: { lat, lng }, language? })` | `client.reverse({ latitude, longitude }, { lang })` | Concatène `landmark`, `locality`, `areas`, `country` dans `formatted_address` |
| `directions({ origin, destination, mode?, language? })` | `client.navigation(...)` (`bicycling` → `'cycling'`) | `{ status, routes: [{ legs: [{ distance: { value, text }, duration: { value, text }, steps: [{ html_instructions, start_location }] }], overview_polyline: { geojson } }] }` |
| `distanceMatrix({ origins, destinations, mode? })` | `client.matrix(...)` | `{ status: 'OK', rows: [{ elements: [{ status: 'OK' \| 'ZERO_RESULTS', duration, distance }] }] }` |
| `staticMapUrl({ center, zoom?, size?, markers? })` | `client.staticMapUrl(...)` | URL prête pour `<img src="...">` |

### 4.2 `MapboxAdapter` ([packages/sdk/src/adapters/mapbox.ts](../../packages/sdk/src/adapters/mapbox.ts#L9-L147))

Prend des paires `MapboxLngLat` (`[longitude, latitude]`, ordre GeoJSON/Mapbox) et effectue automatiquement la conversion vers `{ latitude, longitude }` attendu par OpenAfricaMaps.

| Méthode `MapboxAdapter` | Appel `OamClient` sous-jacent | Particularités de conversion |
|---|---|---|
| `forwardGeocode({ query, country?, proximity?, language?, limit? })` | `client.geocode(...)` | `proximity` `[lng, lat]` → `at`; retourne un GeoJSON `FeatureCollection` avec `center: [lng, lat]` et `properties.plus_code` |
| `reverseGeocode(lngLat, { language? })` | `client.reverse(...)` | Retourne un `FeatureCollection` GeoJSON avec `properties.resolution` (`POLYGON` / `VORONOI` / `NEAREST`) |
| `getDirections({ waypoints, profile?, alternatives?, language? })` | `client.directions(...)` | Premier point = `from`, dernier = `to`, intermédiaires = `via`; mappe `'driving-traffic'` → `'driving'`; retourne `{ code: 'Ok', routes }` |
| `getIsochrone({ coordinates, contoursMinutes, profile? })` | `client.isochrone(...)` | Filtre les contours `polygon !== null` et retourne un `FeatureCollection` GeoJSON (`properties.contour` en minutes) |

### 4.3 Tableau Récapitulatif de Migration (Direct vs Adaptateur)

> Référence complémentaire : [docs/migration-from-google-mapbox.md](../../docs/migration-from-google-mapbox.md).

| Concept | Google Maps Platform | Mapbox APIs | OpenAfricaMaps (Natif `/v1`) |
|---|---|---|---|
| **Authentification** | `?key=...` en query string | `?access_token=...` | En-tête `Authorization: Bearer <clé>` (ou `X-API-Key`) |
| **Ordre des coordonnées** | `lat,lng` | `lng,lat` | `lat,lng` dans les requêtes REST (`latitude`, `longitude` dans le JSON) — GeoJSON `LineString`/`Polygon` reste `[lng, lat]` |
| **Enveloppe de réponse** | Objets plats + `status` | Objets plats + `code` / `FeatureCollection` | Enveloppe uniforme `{ data, meta }` ([05. Architecture API](./05-architecture-api-publique-et-securite.md)) |
| **Modes africains natifs** | `driving`, `walking`, `bicycling` | `driving-traffic`, `driving`, `walking`, `cycling` | `driving`, **`motorcycle`**, **`tricycle`**, **`truck`**, `walking`, `cycling` |
| **Adresses sans rue** | `plus_code` limité | Non natif | Plus Codes globaux + locaux + résolution par **Voronoï de localités** intégrés par défaut |
| **SDK officiel** | `@googlemaps/google-maps-services-js` | `@mapbox/mapbox-sdk` | `@openafricamaps/sdk` + tests unitaires dédiés dans [src/sdk/sdk.spec.ts](../../src/sdk/sdk.spec.ts) |

---

[← 12. CLI `oam` & Opérations](./12-cli-oam-et-operations.md) | [Accueil](./README.md) | [14. Playground & Identité de Marque →](./14-playground-et-identite-de-marque.md)
