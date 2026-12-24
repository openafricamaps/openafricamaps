# @openafricamaps/sdk

Zero-dependency TypeScript/JavaScript SDK for [OpenAfricaMaps](https://github.com/openafricamaps/openafricamaps).

## Quick start

```ts
import { OamClient, createMapLibreOptions } from '@openafricamaps/sdk';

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
```

## Car route served instead of the requested mode

When the installation has no motorcycle, tricycle or truck engine available, the API answers with a car route and says so in `meta.modeFallback`. Check it before guiding a truck, which may not fit on that road:

```ts
const res = await oam.navigation({ from, to, mode: 'truck' });
if (res.meta?.modeFallback) {
  showWarning('This route was computed for a car.');
}
```

## Drop-in migration adapters

- `GoogleMapsAdapter`: compatible with `geocode`, `reverseGeocode`, `directions`, `distanceMatrix`, `staticMapUrl`.
- `MapboxAdapter`: compatible with `forwardGeocode`, `reverseGeocode`, `getDirections`, `getIsochrone`.

## Real-time navigation

`NavigationSession` follows a vehicle along a route from `/v1/navigation`: progress, dynamic ETA, voice announcements and automatic rerouting. It has no dependency, no timer and no DOM or Node API, so it does not depend on the platform. You feed it GPS fixes; it calls you back.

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

A visual demo is in [`examples/navigation-simulator`](https://github.com/openafricamaps/openafricamaps/tree/main/packages/sdk/examples/navigation-simulator) (not part of the npm package).
