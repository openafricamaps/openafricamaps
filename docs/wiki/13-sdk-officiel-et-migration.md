[Accueil](./README.md) › [12. CLI oam, Doctor & Runbooks](./12-cli-oam-et-operations.md) › **13. SDK Officiel `@openafricamaps/sdk` & Migration**

# 13. SDK Officiel `@openafricamaps/sdk` & Migration

> **Résumé rapide :** Le workspace [packages/sdk](../../packages/sdk) fournit un SDK TypeScript **zéro dépendance** (`@openafricamaps/sdk`, v`1.0.0-rc.1`, licence Apache-2.0) regroupant `OamClient` (**30 méthodes** typées avec retry/backoff automatique et parsing `OamApiError`), un helper MapLibre GL JS (`createMapLibreOptions`), deux widgets DOM (`createAddressAutocomplete`, `renderPlacesList`), un moteur de navigation GPS temps réel (`NavigationSession`) ainsi que deux adaptateurs *drop-in* (`GoogleMapsAdapter` et `MapboxAdapter`) pour migrer sans réécriture immédiate.

---

## 1. Architecture & Configuration du Package

Le package vit dans [packages/sdk/](../../packages/sdk) (déclaré comme workspace pnpm dans [pnpm-workspace.yaml](../../pnpm-workspace.yaml)) :

- **Manifeste** ([packages/sdk/package.json](../../packages/sdk/package.json)) :
  - `name` : `@openafricamaps/sdk`, `version` : `1.0.0-rc.1`, `license` : `Apache-2.0`
  - **Zéro `dependencies`** : repose uniquement sur `fetch`, `AbortController`, `URLSearchParams` et le DOM standard (`engines.node >= 18`).
  - Double build **ESM + CommonJS** (`exports` dans `package.json` : `./dist/esm/index.js`, `./dist/cjs/index.js` et déclarations `./dist/cjs/index.d.ts`) via `pnpm build:sdk`.
- **Compilation** ([packages/sdk/tsconfig.json](../../packages/sdk/tsconfig.json) & [tsconfig.esm.json](../../packages/sdk/tsconfig.esm.json)) : `target: "ES2022"`, sorties CJS et ESM natives (`strict: true`, `declaration: true`).
- **Exports publics** ([packages/sdk/src/index.ts](../../packages/sdk/src/index.ts#L1-L14)) :
  - Client & erreurs : `OamClient`, `formatCoordinate`, `OamClientOptions`, `OamApiError`
  - MapLibre & Widgets UI : `createMapLibreOptions`, `MapLibreInitOptions`, `createAddressAutocomplete`, `renderPlacesList`, `AutocompleteWidgetOptions`
  - Navigation temps réel : `NavigationSession`, `NavigationError` et leurs types (`NavigationState`, `NavigationAnnouncement`, `NavigationSessionOptions`…)
  - Adaptateurs de migration : `GoogleMapsAdapter`, `MapboxAdapter`
  - Contrats TypeScript : réexportation complète de [packages/sdk/src/types.ts](../../packages/sdk/src/types.ts)

```mermaid
flowchart LR
  App["Application Web ou Node.js (>= 18)"]
  Native["OamClient (30 methodes + retry)"]
  GAdapter["GoogleMapsAdapter (Google Shapes)"]
  MAdapter["MapboxAdapter (GeoJSON + LngLat)"]
  MapLibre["createMapLibreOptions (MapLibre GL)"]
  Widgets["Widgets DOM (Autocomplete + Places)"]
  Nav["NavigationSession (GPS temps reel)"]
  API["API Publique OpenAfricaMaps (/v1)"]

  App --> Native
  App --> GAdapter
  App --> MAdapter
  App --> MapLibre
  App --> Widgets
  App --> Nav
  Nav --> Native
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

### 2.2 Inventaire Complet des 34 Méthodes de `OamClient`

| Domaine | Méthodes `OamClient` | Endpoints `/v1` correspondants |
|---|---|---|
| **Géocodage & Recherche** (6) | `geocode`, `geocodeBatch`, `autocomplete`, `reverse`, `reverseBatch`, `search` | `/v1/geocode`, `/v1/geocode/batch`, `/v1/geocode/autocomplete`, `/v1/geocode/reverse`, `/v1/geocode/reverse/batch`, `/v1/search` |
| **Lieux / POI** (5) | `places`, `place`, `categories`, `placesAlongRoute`, `aggregatePlaces` | `/v1/places`, `/v1/places/:id`, `/v1/places/categories`, `/v1/places/along-route`, `/v1/places/aggregate` |
| **Géographie** (5) | `countries`, `country`, `areas`, `localities`, `buildings` | `/v1/countries`, `/v1/countries/:iso2`, `/v1/countries/:iso2/areas`, `/v1/localities`, `/v1/buildings` |
| **Routage & Navigation** (8) | `directions`, `navigation`, `eta`, `matrix`, `mapMatching`, `optimize`, `nearest`, `isochrone` | `/v1/directions`, `/v1/navigation`, `/v1/eta`, `/v1/matrix`, `/v1/map-matching`, `/v1/optimize`, `/v1/nearest`, `/v1/isochrone` |
| **Cartes, Styles & Tuiles** (6) | `mapStyles`, `mapMetadata`, `styleUrl`, `staticMapUrl` (`format`, `scale`, `quality`), `pmtilesUrl`, `legalUrl` | `/v1/maps/styles`, `/v1/maps/metadata`, `/v1/maps/styles/:id`, `/v1/maps/static`, `/v1/tiles/basemap.pmtiles`, `/legal` |
| **Hors-ligne & Capacités** (4) | `offlinePacks`, `offlinePackDownloadUrl`, `offlinePackSearchUrl`, `capabilities` | `/v1/offline/packs`, `/v1/offline/packs/:id/download`, `/v1/offline/packs/:id/search`, `/v1/capabilities` |

> [!TIP]
> `styleUrl`, `staticMapUrl` (avec `format: 'svg' | 'png' | 'webp'`, `scale: 1 | 2`, `quality`), `pmtilesUrl` et `offlinePackDownloadUrl` sont des constructeurs d'URL synchrones prêts pour MapLibre GL, `<img>` ou un téléchargeur client.

### 2.3 Contrats de Données Exportés ([packages/sdk/src/types.ts](../../packages/sdk/src/types.ts))

Les interfaces principales exportées par `@openafricamaps/sdk` couvrent :
- **Génériques & Coordonnées** : `LatLng`, `CoordinateInput`, `OamEnvelope<T>` (`{ data: T; meta?: OamMeta }`, où `meta.modeFallback` signale un trajet voiture servi à la place du mode demandé), `TransportMode` (`'driving' | 'motorcycle' | 'tricycle' | 'truck' | 'walking' | 'cycling'`), `AvoidFeature` (`'tolls' | 'ferries' | 'highways' | 'unpaved'`), `StaticMapFormat` (`'svg' | 'png' | 'webp'`).
- **Géocodage & Lieux** : `PlusCodePair` (`global`, `local?`), `GeocodeResultItem` (`source: 'local' | 'osm' | 'plus_code'`, `matchedSubstrings?`, `bbox?`), `ReverseGeocodeResult` (`resolution: 'POLYGON' | 'VORONOI' | 'NEAREST'`, `country`, `breadcrumb`, `locality`, `landmark` avec `direction`, `humanAddress`, `building?`), `Building`, `PlaceItem`, `PlacesAggregateResult`.
- **Routage** : `DirectionsResult`, `Route`, `RouteLeg`, `RouteManeuver` (`type`, `modifier?`, `exit?`, `streetName`, `instruction?`, `voiceInstruction?`, `landmark?`), `EtaResult`, `MatrixResult`, `MapMatchResult`, `OptimizeResult`, `NearestResult`, `IsochroneResult`.
- **Cartes & Offline** : `MapStyleDescriptor`, `OfflinePack`.

---

## 3. Intégration MapLibre & Widgets UI DOM

### 3.1 Helper MapLibre ([packages/sdk/src/maplibre.ts](../../packages/sdk/src/maplibre.ts))

`createMapLibreOptions(options: MapLibreInitOptions)` génère l'objet de configuration compatible avec le constructeur de carte MapLibre GL JS (style vectoriel OpenAfricaMaps et gestion des en-têtes d'authentification / transformation des requêtes vers l'API).

### 3.2 Widgets DOM Zéro-Framework ([packages/sdk/src/widgets.ts](../../packages/sdk/src/widgets.ts))

Deux briques prêtes à l'emploi pour les pages web ou tableaux de bord légers sans React/Vue :
- **`createAddressAutocomplete(options: AutocompleteWidgetOptions)`** : branche un champ `<input>` HTML sur `OamClient.autocomplete(...)` (avec gestion des suggestions, sélection utilisateur et nettoyage des écouteurs).
- **`renderPlacesList(...)`** : génère un rendu HTML structuré d'une liste de `PlaceItem` (nom, catégorie, adresse, distance, état d'ouverture).

---

## 4. Navigation GPS Temps Réel `NavigationSession`

[packages/sdk/src/navigation.ts](../../packages/sdk/src/navigation.ts) suit un véhicule le long d'un itinéraire de `GET /v1/navigation`. L'application transmet chaque point GPS ; la session rappelle l'application. Elle n'utilise ni minuteur, ni API DOM ou Node.

```ts
const session = new NavigationSession(client, {
  destination: [12.65, -7.98],
  mode: 'motorcycle',
});
session.on('progress', (etat) => afficher(etat));
session.on('announcement', ({ stage, distanceMeters, text }) => {
  if (text) parler(stage === 'now' ? text : `Dans ${distanceMeters} mètres, ${text}`);
});
session.on('rerouted', ({ route }) => tracer(route.geometry));
await session.start([12.6392, -8.0028]);
session.updatePosition(latitude, longitude, cap, vitesse); // degrés depuis le nord, m/s
```

### 4.1 Fonctionnement

| Fonction | Règle |
|---|---|
| **Projection** | Recherche limitée à ce que le véhicule a pu parcourir depuis le dernier point : pas de saut vers un second passage quand la route se croise ou revient dans la même rue |
| **ETA dynamique** | Durées des étapes de l'API, ajustées au rythme réellement observé (hors arrêts), puis ajoutées à l'heure courante |
| **Annonces** | Environ 200 m (`far`), 50 m (`near`) et à la manœuvre (`now`), une seule fois chacune |
| **Hors itinéraire** | Plus de 45 m pendant 5 s, ou retour en arrière net sur la route ; un point GPS isolé est ignoré |
| **Recalcul** | `client.navigation(...)` depuis la position courante vers le prochain arrêt, avec 10 s minimum entre deux essais |
| **Arrivée** | À 25 m de la fin du tracé, ou de l'arrêt lui-même si le véhicule y parvient par une autre rue |

Tous ces seuils sont configurables : voir le [README du SDK](../../packages/sdk/README.md#options).

> [!IMPORTANT]
> `announcement.text` reprend `voiceInstruction`, sans distance. Ne lisez pas `instruction` à voix haute : elle contient la distance depuis la manœuvre **précédente** (« Dans 1,6 kilomètres, tu tournes à gauche »), fausse à 200 m du virage. `text` vaut `null` avant l'arrivée, car la phrase de l'API annonce alors une arrivée déjà faite dans certaines langues.

### 4.2 Pannes et cas limites

- **Recalcul en échec ou hors connexion** : l'ancien itinéraire est conservé, l'événement `error` (`REROUTE_FAILED`) est émis, et un nouvel essai part au premier point GPS suivant le délai. Revenir sur l'ancien tracé relance le guidage sans réseau.
- **Réponse tardive** : ignorée si un itinéraire plus récent est appliqué, si le véhicule est revenu sur la route ou après `stop()`.
- **GPS dégradé** : coordonnées invalides (`INVALID_POSITION`) et sauts impossibles (`GPS_JUMP`) sont signalés et ignorés ; trois points cohérents au nouvel endroit sont acceptés.
- **Départ dans une cour, loin de la route** : pas de recalcul tant que le véhicule ne s'en éloigne pas davantage.
- **Étapes intermédiaires (`waypoints`)** : une requête par étape. Le recalcul ne remplace que l'étape en cours, donc un arrêt déjà fait n'est jamais revisité. `skipWaypoint()` en abandonne un.

### 4.3 Tests et simulateur

- [src/sdk/navigation.spec.ts](../../src/sdk/navigation.spec.ts) rejoue des traces GPS dans Bamako avec une horloge injectée.
- [packages/sdk/examples/navigation-simulator](../../packages/sdk/examples/navigation-simulator/README.md) montre le suivi, la déviation et le recalcul sur la carte. Cette démo n'est pas incluse dans le package npm.

---

## 5. Adaptateurs *Drop-In* & Guide de Migration

Pour réduire le coût d'adoption sur des bases de code existantes, le SDK embarque deux adaptateurs traduisant les formats Google Maps et Mapbox vers `OamClient`.

### 5.1 `GoogleMapsAdapter` ([packages/sdk/src/adapters/google-maps.ts](../../packages/sdk/src/adapters/google-maps.ts#L7-L174))

Accepte `{ lat, lng }` (format Google) ou `CoordinateInput` et convertit automatiquement via le helper interne `toCoord`.

| Méthode `GoogleMapsAdapter` | Appel `OamClient` sous-jacent | Format de retour simulé |
|---|---|---|
| `geocode({ address, region?, language? })` | `client.geocode({ q, country, lang })` | `{ status: 'OK' \| 'ZERO_RESULTS', results: [{ formatted_address, geometry: { location: { lat, lng } }, plus_code?: { global_code, compound_code } }] }` |
| `reverseGeocode({ latlng: { lat, lng }, language? })` | `client.reverse({ latitude, longitude }, { lang })` | Concatène `landmark`, `locality`, `areas`, `country` dans `formatted_address` |
| `directions({ origin, destination, mode?, language? })` | `client.navigation(...)` (`bicycling` → `'cycling'`) | `{ status, routes: [{ legs: [{ distance: { value, text }, duration: { value, text }, steps: [{ html_instructions, start_location }] }], overview_polyline: { geojson } }] }` |
| `distanceMatrix({ origins, destinations, mode? })` | `client.matrix(...)` | `{ status: 'OK', rows: [{ elements: [{ status: 'OK' \| 'ZERO_RESULTS', duration, distance }] }] }` |
| `staticMapUrl({ center, zoom?, size?, markers? })` | `client.staticMapUrl(...)` | URL prête pour `<img src="...">` |

### 5.2 `MapboxAdapter` ([packages/sdk/src/adapters/mapbox.ts](../../packages/sdk/src/adapters/mapbox.ts#L9-L147))

Prend des paires `MapboxLngLat` (`[longitude, latitude]`, ordre GeoJSON/Mapbox) et effectue automatiquement la conversion vers `{ latitude, longitude }` attendu par OpenAfricaMaps.

| Méthode `MapboxAdapter` | Appel `OamClient` sous-jacent | Particularités de conversion |
|---|---|---|
| `forwardGeocode({ query, country?, proximity?, language?, limit? })` | `client.geocode(...)` | `proximity` `[lng, lat]` → `at`; retourne un GeoJSON `FeatureCollection` avec `center: [lng, lat]` et `properties.plus_code` |
| `reverseGeocode(lngLat, { language? })` | `client.reverse(...)` | Retourne un `FeatureCollection` GeoJSON avec `properties.resolution` (`POLYGON` / `VORONOI` / `NEAREST`) |
| `getDirections({ waypoints, profile?, alternatives?, language? })` | `client.directions(...)` | Premier point = `from`, dernier = `to`, intermédiaires = `via`; mappe `'driving-traffic'` → `'driving'`; retourne `{ code: 'Ok', routes }` |
| `getIsochrone({ coordinates, contoursMinutes, profile? })` | `client.isochrone(...)` | Filtre les contours `polygon !== null` et retourne un `FeatureCollection` GeoJSON (`properties.contour` en minutes) |

### 5.3 Tableau Récapitulatif de Migration (Direct vs Adaptateur)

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

[← 12. CLI `oam` & Opérations](./12-cli-oam-et-operations.md) | [Accueil](./README.md) | [14. Swagger & Identité de Marque →](./14-swagger-et-identite-de-marque.md)
