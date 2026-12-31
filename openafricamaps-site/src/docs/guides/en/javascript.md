# OpenAfricaMaps SDK for JavaScript

> The whole API, the map, an address field and the guidance, with no dependency.

## Install

Browser or Node.js 18 and later.

```bash
npm install @openafricamaps/sdk
```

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

## Call the API

```ts
import { OamApiError } from '@openafricamaps/sdk';

try {
  const { data } = await oam.places({ category: 'pharmacie', near: [12.6392, -8.0028] });
  console.log(data[0].name);
} catch (error) {
  if (error instanceof OamApiError) console.log(error.code, error.requestId);
}
```

See [the methods](/docs/sdks#the-methods). Each one has its example in the page of its API.

## Display the map

Nothing else to install: the map engine and its styles are in the SDK. The box needs a height.

```ts
import { OamMap } from '@openafricamaps/sdk/map';

// <div id="map" style="height: 400px"></div>
const map = new OamMap('#map', {
  client: oam,
  center: [12.6392, -8.0028], // latitude first
  zoom: 13,
  theme: 'light',
  lang: 'en',
});

map.setMarkers([{ id: 'shop', point: [12.65, -8.0], label: 'Shop' }]);
map.on('markerclick', (marker) => console.log(marker.id));
```

| To | Use |
| :--- | :--- |
| Draw | `setMarkers`, `setLines`, `setZones`, `setPosition`: each call replaces what it drew before |
| Move the view | `moveTo`, `fit`, `zoomBy`, `visibleBounds` |
| Change the look | `setTheme`, `setLang`: what you drew stays |
| React, with `map.on(…)` | `ready`, `click`, `longpress`, `markerclick`, `usermove`, `error` |
| Close | `destroy()` |

- The key can be read in the page: use a public key. It only goes to your server.
- With Next.js, create the map in `useEffect` and call `destroy()` when leaving.
- The keyboard moves the map but does not reach the markers: show the places in a list too.

### Icons on the markers

```ts
map.setMarkers([
  { id: 'moto', point: [12.65, -8.0], label: 'Awa', color: '#0f766e', icon: 'motorcycle' },
  { id: 'shop', point: [12.64, -8.01], icon: { url: '/logo.png', size: 48 } },
]);
```

The names are `motorcycle`, `bicycle`, `car`, `bus`, `truck`, `shop`, `market`, `restaurant`, `hotel`, `home`, `pharmacy`, `hospital`, `school`, `bank`, `fuel`, `garage`, `package`, `person`, `flag`, `star`. The icon is drawn inside the dot, in the `color` of the marker; it turns dark on a light colour.

Your own picture takes the place of the dot. `size` is its longest side, 40 by default. The dot stays while the picture loads, and if it cannot be read. A picture of another site must allow yours (CORS), and `img-src` must allow it if the page has a Content Security Policy.

## Draw a route

```ts
const { data } = await oam.directions({ from: [12.6392, -8.0028], to: [12.65, -7.98], mode: 'motorcycle' });
const route = data.routes[0].geometry;

map.setLines([{ id: 'route', points: route }]);
await map.fit(route);
```

## Credits on the map

The map always shows the OpenAfricaMaps icon and “© OpenStreetMap”. A click opens a window with the sources and their licenses. The licenses of the data require it: do not remove it.

## Use your own MapLibre

If your page already has a MapLibre map, keep it. The SDK gives its options and the credits.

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
map.addControl(createOamAttributionControl(oam, { lang: 'en' }));
```

## Add an address field

Without React or any other library. The function returns what you need to remove it.

```ts
import { createAddressAutocomplete, renderPlacesList } from '@openafricamaps/sdk';

const input = document.querySelector<HTMLInputElement>('#address')!;
const remove = createAddressAutocomplete(input, oam, {
  at: [12.6392, -8.0028],
  limit: 5,
  onSelect: (found) => map.moveTo([found.latitude, found.longitude], { zoom: 16 }),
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
