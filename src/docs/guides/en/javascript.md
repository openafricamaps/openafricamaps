# OpenAfricaMaps SDK for JavaScript

> The whole API, the map, an address field and the guidance, with no dependency.

## Install

Browser or Node.js 18 and later. The SDK is not on npm yet: build it in `packages/sdk` with `pnpm build:sdk`, then install the folder.

```ts
import { OamClient } from '@openafricamaps/sdk';

const oam = new OamClient({
  baseUrl: 'https://maps.example.org/v1',
  apiKey: 'your-public-key',
  timeoutMs: 15_000, // default value
  maxRetries: 2,     // for the answers 429 and 503
});
```

A position is written `[latitude, longitude]`, `{ latitude, longitude }` or `'latitude,longitude'`. Each method answers `{ data, meta, attribution, requestId }`.

## All the methods

| Family | Methods |
| :--- | :--- |
| Maps | `mapStyles`, `mapMetadata`, `styleUrl`, `staticMapUrl`, `pmtilesUrl`, `offlinePacks`, `offlinePackDownloadUrl`, `offlinePackSearchUrl` |
| Routes | `directions`, `eta`, `navigation`, `matrix`, `optimize`, `optimizeFleet`, `isochrone`, `mapMatching`, `nearest` |
| Places | `places`, `place`, `categories`, `search`, `autocomplete`, `placesAlongRoute`, `aggregatePlaces`, `geocode`, `geocodeBatch`, `reverse`, `reverseBatch`, `encodePlusCode`, `decodePlusCode`, `validateAddress` |
| Regions | `countries`, `country`, `areas`, `area`, `localities`, `geofence`, `timeZone` |
| Service | `capabilities`, `health`, `legalUrl` |

Each method has its example in the page of its API.

## Display the map

The map is drawn with MapLibre, installed alongside (`pnpm add maplibre-gl`).

```ts
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { createMapLibreOptions, createOamAttributionControl } from '@openafricamaps/sdk';

const map = new maplibregl.Map({
  container: 'map',
  center: [-8.0028, 12.6392], // longitude first, for MapLibre
  zoom: 12,
  ...createMapLibreOptions(oam, { style: 'light', lang: 'en' }),
});
map.addControl(createOamAttributionControl(oam));
```

The last line shows the sources of the data. Their licenses require it: do not remove it.

## Draw a route

```ts
const { data } = await oam.directions({ from: [12.6392, -8.0028], to: [12.65, -7.98], mode: 'motorcycle' });

map.addSource('route', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: data.routes[0].geometry } });
map.addLayer({ id: 'route', type: 'line', source: 'route', paint: { 'line-color': '#C4502A', 'line-width': 5 } });
```

Do it after the `load` event of the map.

## Add an address field

Without React or any other library. The function returns what you need to remove it.

```ts
import { createAddressAutocomplete, renderPlacesList } from '@openafricamaps/sdk';

const input = document.querySelector<HTMLInputElement>('#address')!;
const remove = createAddressAutocomplete(input, oam, {
  at: [12.6392, -8.0028],
  limit: 5,
  onSelect: (found) => map.flyTo({ center: [found.longitude, found.latitude], zoom: 16 }),
});

const { data } = await oam.places({ category: 'pharmacie', near: [12.6392, -8.0028] });
renderPlacesList(document.querySelector<HTMLElement>('#places')!, data);
```

## Guide a driver

`NavigationSession` follows the vehicle. You give it the GPS positions, it answers with events.

```ts
import { NavigationSession } from '@openafricamaps/sdk';

const session = new NavigationSession(oam, {
  destination: [12.65, -7.98],
  waypoints: [[12.6447, -7.9995]], // stops, optional
  mode: 'motorcycle',
  lang: 'en',
});

session.on('progress', (state) => console.log(state.remainingDistanceMeters));
session.on('announcement', ({ stage, distanceMeters, text }) => {
  if (!text) return;
  speechSynthesis.speak(new SpeechSynthesisUtterance(stage === 'now' ? text : `In ${distanceMeters} meters, ${text}`));
});
session.on('arrival', () => navigator.geolocation.clearWatch(watch));

await session.start([12.6392, -8.0028]);
const watch = navigator.geolocation.watchPosition(({ coords }) =>
  session.updatePosition(coords.latitude, coords.longitude, coords.heading, coords.speed));
```

| Event | When |
| :--- | :--- |
| `progress` | At each accepted position |
| `announcement` | At 200 m, at 50 m and at the turn |
| `maneuver` | The next maneuver changed |
| `offroute` | More than 45 m away from the route for 5 s |
| `rerouting`, `rerouted` | A new route is requested, then received |
| `waypoint`, `arrival` | A stop or the destination is reached, within 25 m |
| `error` | A problem; the guidance goes on |

You can set these distances: `offRouteThresholdMeters`, `offRouteWindowMs`, `arrivalRadiusMeters`, `announcementDistances`, `autoReroute`.

Without a network, the old route stays and the request goes out again later. An absurd position is reported and ignored. `skipWaypoint()` skips a stop.

Say `announcement.text`, never `instruction`: the distance in the latter is counted from the previous maneuver.
