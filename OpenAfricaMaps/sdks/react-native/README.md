# OpenAfricaMaps SDK for React Native

[Documentation](https://openafricamaps.vercel.app/docs/react-native), in English and in French.

The whole API, a map, turn-by-turn navigation, offline maps, a search field and adapters for apps written for Google Maps or Mapbox. For Android and iOS.

It adds the mobile parts to [`@openafricamaps/sdk`](https://github.com/openafricamaps/openafricamaps/tree/main/OpenAfricaMaps/sdks/sdk) and exports all of it, so one import is enough.

## Installing

```bash
npm install @openafricamaps/react-native @maplibre/maplibre-react-native

# Only for offline maps
npm install react-native-blob-util @op-engineering/op-sqlite
```

| | React Native | Native modules |
| :-- | :-: | :-- |
| Client, navigation, widgets, map | 0.80 or later | `@maplibre/maplibre-react-native` 11.5 or later |
| Offline maps | 0.84 or later | `react-native-blob-util` 1.2, `@op-engineering/op-sqlite` 19 or later |

For offline maps, add this to the `package.json` of your app, then build it again:

```json
"op-sqlite": { "fts5": true, "rtree": true }
```

**Expo**: use a [development build](https://docs.expo.dev/develop/development-builds/introduction/). Expo Go does not work: it lacks these native modules. Add the plugins to `app.json`:

```json
"plugins": ["@maplibre/maplibre-react-native", "react-native-blob-util"]
```

Release builds refuse `http://` addresses: use `https`.

## Calling the API

```ts
import { OamApiError, OamClient } from '@openafricamaps/react-native';

const oam = new OamClient({ baseUrl: 'https://maps.example.org', apiKey: '…' });

try {
  const places = await oam.places({ category: 'pharmacie', near: [12.6392, -8.0028] });
  const trip = await oam.directions({
    from: [12.6392, -8.0028],
    to: places.data[0].location,
    mode: 'motorcycle',
  });
  if (trip.meta.modeFallback) warnTheRider();
} catch (error) {
  if (error instanceof OamApiError) console.log(error.code, error.requestId);
}
```

Every method is described in the [wiki](https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/docs/wiki/SDK.md). A request stops after 15 seconds with a `TimeoutError`; 429 and 503 are tried again twice. Without a network, `fetch` throws a `TypeError`.

The key ends up in the app, where anyone can read it: give it only the rights the app needs.

## Showing a map

```tsx
const map = useRef<OamMapController>(null);

<OamMap
  ref={map}
  client={oam}
  center={[12.6392, -8.0028]}
  theme="dark"
  lang="fr"
  markers={places.map((place) => ({ id: place.id, point: place.location, label: place.name }))}
  lines={[{ id: 'route', points: route.geometry }]}
  position={position}
  onReady={(controller) => void controller.fit(route.geometry)}
  onMarkerPress={(marker) => open(marker.id)}
  onLongPress={(point) => dropPin(point)}
/>
```

Change the props to change what the map shows; use the controller to move the camera: `moveTo`, `fit`, `zoomBy`, `visibleBounds`. `controller.maplibre` and `children` give access to everything else in [MapLibre React Native](https://maplibre.org/maplibre-react-native/).

- The map takes the room left by its parent, which needs a height.
- `zones` draws areas: it takes the `geometry` of an isochrone or of a boundary as it is.
- The map does not read the GPS: pass the `position` your app gets.
- The credits are the OpenAfricaMaps icon and an "i", always in sight: a press opens a window that names OpenStreetMap and the other sources, with their licences. It works without a network, in French or in English. The licence of the map data requires these credits. The guideline of the OpenStreetMap Foundation prefers its name in sight without a press: to follow it to the letter, also show "© OpenStreetMap" in your app, on its first screen for example. Move them with `creditsStyle`, for instance above the navigation bar of the phone, or set `showCredits={false}` and place `OamCredits` yourself.

### Icons on the markers

```tsx
<OamMap
  client={oam}
  center={[12.6392, -8.0028]}
  markers={[
    { id: 'moto', point: [12.65, -8.0], label: 'Awa', color: '#0f766e', icon: 'motorcycle' },
    { id: 'shop', point: [12.64, -8.01], icon: { source: require('./logo.png'), size: 48 } },
  ]}
/>
```

The names are `motorcycle`, `bicycle`, `car`, `bus`, `truck`, `shop`, `market`, `restaurant`, `hotel`, `home`, `pharmacy`, `hospital`, `school`, `bank`, `fuel`, `garage`, `package`, `person`, `flag`, `star`. The icon is drawn inside the dot, in the `color` of the marker; it turns dark on a light colour.

Your own picture, from the app or from an address (`{ uri: 'https://…' }`), takes the place of the dot. `size` is its longest side, 40 by default. The dot stays while the picture loads, and if it cannot be read.

## Searching and listing places

```tsx
<OamSearchField
  client={oam}
  near={position}
  country="ml"
  onSelect={(choice) => void map.current?.moveTo(choice.point)}
/>

<OamPlacesList places={places} openLabel="Ouvert" closedLabel="Fermé" onPress={open} />
```

`useOamSuggestions(oam, text, { near })` gives the same suggestions to a field of your own.

## Guiding a driver

```tsx
const { state, route, start, stop, updatePosition } = useNavigation(oam, {
  onAnnouncement: ({ text }) => text && speak(text),
  onArrival: () => finish(),
});

await start({ from: [12.6392, -8.0028], destination: [12.65, -7.98], mode: 'motorcycle', lang: 'fr' });
// For each GPS position: heading in degrees, speed in m/s.
updatePosition(latitude, longitude, heading, speed);
```

`state` holds the distances, the next manoeuvre and the arrival time. Guidance stops when the screen closes. To keep it across screens, use `NavigationSession` directly; its rules are in the [wiki](https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/docs/wiki/SDK.md). `RouteDrive` moves along a route without a GPS, to try all this at a desk.

## Working without a network

A pack holds the map and the search of an area; routes still need the network. The operator of the API builds the packs.

```tsx
import { OfflineMaps } from '@openafricamaps/react-native/offline';

const maps = new OfflineMaps(oam);

// Once, with a network.
const [pack] = (await oam.offlinePacks()).data;
await maps.download(pack, { lang: 'fr', onProgress: (done) => show(done) });

// Then without one.
const [area] = await maps.installed();
<OamMap client={oam} center={area.center} mapStyle={area.style()} />;
await area.search('hopital gab', { near: position });
await area.nearby(position, { category: 'pharmacie' });
<OamSearchField client={oam} onSelect={go} fallback={area.suggest} />;
```

- A cut download goes on where it stopped when you call `download()` again, also after the app was closed. Each file is checked against its SHA-256 fingerprint. `signal` stops a download and keeps what was received.
- `area.isOlderThan(pack)` says when to download again. The previous version works until the new one is complete.
- The first pack also brings the letters of the map, about 3 MB, which the others share.
- Call `area.close()` before `maps.delete(id)`.
- The key is never written on the device.

## Coming from Google Maps or Mapbox

`GoogleMapsAdapter` and `MapboxAdapter` answer with the JSON of their web services, so the code that reads it does not change. See the [SDK for JavaScript](https://github.com/openafricamaps/openafricamaps/tree/main/OpenAfricaMaps/sdks/sdk).

## Working on this package

```bash
pnpm build:sdk                # at the root: its types are read here
cd sdks/react-native
pnpm typecheck && pnpm lint && pnpm test
pnpm build && pnpm bundle:example
OAM_URL=http://localhost:3005 pnpm test live   # reads a running service that has an offline pack
```

[`example/App.tsx`](https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/sdks/react-native/example/App.tsx) shows everything on one screen.

What was checked on a computer:

- the components and hooks, with the native map replaced by a fake one;
- downloads, with the JavaScript of `react-native-blob-util` and its native side replaced by Node.js files, and a real pack of Bamako;
- the example, bundled for Android and iOS with React Native 0.89 and compiled for Hermes;
- the client, the navigation and the offline search, run in the Hermes engine with the Babel preset of React Native 0.80.

On a phone, the map and a route were seen in [OAM-Ride](https://github.com/openafricamaps/openafricamaps/tree/main/showcase/oam-ride), a sample Expo app, on a Samsung Galaxy A16. The guidance on the road, the voice and the offline maps were not tried there. It has never run on an iPhone.
