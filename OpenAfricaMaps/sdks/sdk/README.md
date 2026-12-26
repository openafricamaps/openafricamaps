# OpenAfricaMaps SDK for JavaScript

`@openafricamaps/sdk`: the whole API of [OpenAfricaMaps](https://github.com/openafricamaps/openafricamaps), a map, a search field and turn-by-turn navigation, in TypeScript, without any dependency.

## Quick start

```ts
import { OamClient, createMapLibreOptions, createOamAttributionControl } from '@openafricamaps/sdk';

const oam = new OamClient({
  baseUrl: 'https://maps.example.org/v1',
  apiKey: process.env.OAM_API_KEY,
});

const geo = await oam.geocode({ q: 'Badalabougou', country: 'ml' });
const route = await oam.directions({
  from: [12.6392, -8.0028],
  to: [12.65, -7.98],
  mode: 'motorcycle',
});

// With MapLibre GL JS
const map = new maplibregl.Map({
  container: 'map',
  ...createMapLibreOptions(oam, { style: 'light', lang: 'fr' }),
});
map.addControl(createOamAttributionControl(oam)); // the credits, required by the licences
```

## Methods

Positions are `[latitude, longitude]`, `{ latitude, longitude }` or `'lat,lng'`. GeoJSON (`route`, `polygon`, `geometry`, `boundary`) and `bbox` keep the GeoJSON order, longitude first.

### Maps

| Method | Endpoint | Returns |
|---|---|---|
| `mapStyles()`, `mapMetadata()` | `GET /maps/styles`, `GET /maps/metadata` | Map styles, tile addresses |
| `offlinePacks()` | `GET /maps/offline/packs` | Downloadable packs |

### Routes

| Method | Endpoint | Returns |
|---|---|---|
| `directions({ from, to, via, mode, alternatives, avoid, departureTime })` | `GET` or `POST /routes/directions` | Routes |
| `eta({ from, to, mode, avoid, departAt })` | `GET /routes/eta` | Arrival time |
| `navigation({ from, to, mode, lang, avoid, departureTime, destinationName })` | `GET /routes/navigation` | Route with written and spoken instructions |
| `matrix({ origins, destinations, mode })` | `GET /routes/matrix` | Durations and distances |
| `optimize({ waypoints, mode, roundtrip, source, destination })` | `POST /routes/optimize` | Best order of the stops of one driver |
| `optimizeFleet({ vehicles, stops, mode, departureTime, balance, geometry })` | `POST /routes/optimize/fleet` | Stops shared between several drivers, within capacities and hours |
| `isochrone({ center, contours, mode })` | `GET /routes/isochrone` | Area reachable in some minutes |
| `mapMatching({ path, mode })` | `POST /routes/map-matching` | GPS track placed on the roads |
| `nearest(at, { mode, number })` | `GET /routes/nearest` | Nearest road points |

### Places

| Method | Endpoint | Returns |
|---|---|---|
| `places({ area, locality, category, q, near, radiusMeters, bbox, openNow, limit, cursor, … })` | `GET /places` | One page of places |
| `place(id)` | `GET /places/{id}` | One place |
| `categories()` | `GET /places/categories` | Place categories |
| `search({ q, near, radiusMeters, country, limit, worldwide })` | `GET /places/search` | `{ places, addresses }` |
| `autocomplete({ q, … })` | `GET /places/autocomplete` | Suggestions with `matchedSubstrings`; empty under 3 characters |
| `placesAlongRoute({ route, bufferMeters, … })` | `POST /places/along-route` | Places near a route |
| `aggregatePlaces({ center, radiusMeters })` or `({ polygon })` | `POST /places/aggregate` | Number of places per category |
| `geocode({ q, country, lang, at, limit, worldwide })` | `GET /places/geocode` | Areas, localities, streets, places |
| `geocodeBatch(items)` | `POST /places/geocode/batch` | One `{ index, ok, results }` or `{ index, ok, error }` per item |
| `reverse(at, { detail, lang })` | `GET /places/geocode/reverse` | Areas, locality, landmark, `humanAddress`; the street with `detail: 'address'` |
| `reverseBatch(points, { detail })` | `POST /places/geocode/reverse/batch` | One `{ index, ok, result }` or `{ index, ok, error }` per point |
| `encodePlusCode(at, { near, length })`, `decodePlusCode(code, { near })` | `GET /places/plus-codes` | Plus Code of a position, position of a Plus Code |
| `validateAddress({ address, country, near })` | `GET /places/address-validation` | `verdict`, `suggestedAddress` and the status of each piece |

### Regions

| Method | Endpoint | Returns |
|---|---|---|
| `countries()`, `country(iso2)` | `GET /regions/countries`, `GET /regions/countries/{iso2}` | Countries served |
| `areas(iso2, { level, parent, q, limit })` | `GET /regions/countries/{iso2}/areas` | Administrative areas |
| `area(idOrSlug)` | `GET /regions/areas/{idOrSlug}` | One area and its `breadcrumb` |
| `localities({ country, area, kind, q, limit, geometry })` | `GET /regions/localities` | Cities, villages, neighbourhoods |
| `geofence({ points, zones })` | `POST /regions/geofence` | Zones that contain each point, or the nearest one |
| `timeZone(at, { time, lang })` | `GET /regions/timezone` | Time zone and local time |

### Service

| Method | Endpoint | Returns |
|---|---|---|
| `capabilities()`, `health()` | `GET /capabilities`, `GET /health` | What the server can do, whether it answers |

These return an address, without calling the API: `styleUrl`, `staticMapUrl`, `pmtilesUrl`, `offlinePackDownloadUrl`, `offlinePackSearchUrl`, `legalUrl`. Except for `legalUrl`, it contains your API key: use a public key in a web page.

### Answers

Every method resolves to `{ data, meta, attribution, requestId }`. Show `attribution` next to the data: its licences require it. `meta` holds `count`, `limit` and, for `places()`, the cursor of the next page:

```ts
let cursor: string | undefined;
do {
  const page = await oam.places({ country: 'ml', category: 'pharmacie', cursor });
  page.data.forEach(show);
  cursor = page.meta.nextCursor ?? undefined;
} while (cursor);
```

A geocoding result without a known centre has `location: null`. `displayName`, when present, tells apart streets with the same name.

A refused request throws an `OamApiError` with `code`, `status`, `field`, `requestId` and `docs`. Answers 429 and 503 are retried first (`maxRetries`, 2 by default).

## Car route served instead of the requested mode

When the installation has no motorcycle, tricycle or truck engine available, the API answers with a car route and says so in `meta.modeFallback`. Check it before guiding a truck, which may not fit on that road:

```ts
const res = await oam.navigation({ from, to, mode: 'truck' });
if (res.meta.modeFallback) {
  showWarning('This route was computed for a car.');
}
```

## Drop-in migration adapters

- `GoogleMapsAdapter`: compatible with `geocode`, `reverseGeocode`, `placeAutocomplete`, `nearbySearch`, `placeDetails`, `validateAddress`, `directions`, `distanceMatrix`, `timezone`, `staticMapUrl`.
- `MapboxAdapter`: compatible with `forwardGeocode`, `reverseGeocode`, `getDirections`, `getMatrix`, `getOptimization`, `getIsochrone`.

Languages may carry a region (`pt-BR`). A car route served to a motorcycle is reported in the `warnings` of the Google route. Mapbox steps carry an `instruction` when `language` is set, between two points and without `alternatives`.

## Real-time navigation

`NavigationSession` follows a vehicle along a route from `/v1/routes/navigation`: progress, dynamic ETA, voice announcements and automatic rerouting. It has no dependency, no timer and no DOM or Node API, so it does not depend on the platform. You feed it GPS fixes; it calls you back.

```ts
import { NavigationSession } from '@openafricamaps/sdk';

const session = new NavigationSession(oam, {
  destination: [12.65, -7.98],
  waypoints: [[12.6447, -7.9995]], // optional stops, in order
  mode: 'motorcycle',
});

session.on('progress', (state) => render(state));
session.on('announcement', ({ stage, distanceMeters, text, maneuver }) => {
  // `text` never contains a distance: add it yourself.
  if (stage === 'now') speak(text ?? '');
  else if (text) speak(`In ${distanceMeters} meters, ${text}`);
  else if (maneuver.type === 'arrive') speak(`Destination in ${distanceMeters} meters`);
});
session.on('rerouted', ({ route }) => drawRoute(route.geometry));
session.on('arrival', () => navigator.geolocation.clearWatch(watch));
session.on('error', (error) => console.warn(error.code, error.cause));

await session.start([12.6392, -8.0028]);

const watch = navigator.geolocation.watchPosition(
  ({ coords }) =>
    session.updatePosition(coords.latitude, coords.longitude, coords.heading, coords.speed),
  console.warn,
  { enableHighAccuracy: true },
);
```

`heading` is in degrees clockwise from north and `speed` in m/s, as in the Geolocation API. Both are optional; the heading helps when a route comes back along the same street.

### Events

`on(event, listener)` returns the function that unsubscribes. Subscribe before `start()`.

| Event | When | Payload |
|---|---|---|
| `progress` | Every accepted fix and route change | `NavigationState` |
| `announcement` | About 200 m (`far`), 50 m (`near`) and at the manoeuvre (`now`), each once | `{ stage, distanceMeters, text, maneuver }` |
| `maneuver` | The next manoeuvre changed | `{ maneuver, distanceMeters }` |
| `offroute` | More than 45 m away for 5 s, or driving back along the route | `NavigationState` |
| `rerouting` / `rerouted` | Route requested / replaced | `NavigationState` / `{ route, state }` |
| `waypoint` / `arrival` | Stop reached / trip finished | `{ index, location }` / `NavigationState` |
| `error` | See below; the session keeps running | `NavigationError` |

`NavigationState` holds `remainingDistanceMeters`, `remainingDurationSeconds`, `etaMs`, `nextManeuver`, `distanceToNextManeuverMeters`, `nextStop`, `snappedPosition`, `distanceFromRouteMeters`, `isOffRoute` and `isRerouting`. It is also available at any time as `session.state`.

### Options

| Option | Default | |
|---|---|---|
| `offRouteThresholdMeters` | `45` | Distance to the route beyond which a fix is off route |
| `offRouteWindowMs` | `5000` | How long it must last, so that one noisy fix is ignored |
| `autoReroute` | `true` | When `false`, call `session.reroute()` yourself |
| `rerouteCooldownMs` | `10000` | Minimum delay between two reroutes, also after a failure |
| `rerouteTimeoutMs` | `20000` | After this, an unanswered request no longer blocks the next one |
| `arrivalRadiusMeters` | `25` | Distance at which a stop counts as reached |
| `announcementDistances` | `{ far: 200, near: 50, now: 15 }` | |
| `maxSpeedMps` | `60` | A fix implying more is ignored as a GPS jump |
| `now` | `Date.now` | Clock, for tests and simulations |

### When things go wrong

- **Reroute fails or the device is offline:** the previous route is kept, `error` fires with `REROUTE_FAILED` (original error in `cause`), and the next fix after the cooldown tries again. Coming back to the old route resumes guidance without the network.
- **Late answers:** an answer older than the current route, or received after `stop()`, is ignored.
- **Bad fixes:** `INVALID_POSITION` and `GPS_JUMP` are reported and skipped; `updatePosition()` never throws because of them. Three consistent fixes at a new place are believed.
- **First request fails:** `start()` rejects with the client error, and can be called again.
- **Waypoints:** each leg is its own request. A reroute only replaces the current leg, so a stop already reached is never visited again. `skipWaypoint()` gives one up.

Retries happen on the next `updatePosition()` call, since the session has no timer. In the last metres (`arrivalRadiusMeters`), the arrival replaces the `now` announcement of any remaining turn.

A visual demo is in [`examples/navigation-simulator`](https://github.com/openafricamaps/openafricamaps/tree/main/OpenAfricaMaps/sdks/sdk/examples/navigation-simulator) (not part of the npm package).
