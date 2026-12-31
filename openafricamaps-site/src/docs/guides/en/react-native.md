# OpenAfricaMaps SDK for React Native

> The whole API, a map, a search field, the guidance and offline maps, for Android and iOS.

## Install

```bash
npm install @openafricamaps/react-native @maplibre/maplibre-react-native

# Only for offline maps
npm install react-native-blob-util @op-engineering/op-sqlite
```

| | React Native | Native modules |
| :--- | :--- | :--- |
| API, map, search field, guidance | 0.80 or later | `@maplibre/maplibre-react-native` 11.5 or later |
| Offline maps | 0.84 or later | `react-native-blob-util` 1.2, `@op-engineering/op-sqlite` 19 or later |

With Expo, use a development build: Expo Go lacks these native modules. Add the plugins to `app.json`:

```json
"plugins": ["@maplibre/maplibre-react-native", "react-native-blob-util"]
```

For offline maps, add this to the `package.json` of your app, then build it again:

```json
"op-sqlite": { "fts5": true, "rtree": true }
```

A published app refuses `http://` addresses: use `https`.

## Call the API

```ts
import { OamApiError, OamClient } from '@openafricamaps/react-native';

const oam = new OamClient({ baseUrl: 'https://maps.example.org', apiKey: 'your-public-key' });

try {
  const places = await oam.places({ category: 'pharmacie', near: [12.6392, -8.0028] });
  const trip = await oam.directions({
    from: [12.6392, -8.0028],
    to: places.data[0].location,
    mode: 'motorcycle',
  });
  console.log(trip.data.routes[0].durationSeconds);
} catch (error) {
  if (error instanceof OamApiError) console.log(error.code, error.requestId);
}
```

This package holds all of the [SDK for JavaScript](/docs/javascript): one import is enough. See [the methods](/docs/sdks#the-methods). Without a network, `fetch` throws a `TypeError`.

## Display the map

```tsx
import { OamMap, type OamMapController } from '@openafricamaps/react-native';

const map = useRef<OamMapController>(null);

<OamMap
  ref={map}
  client={oam}
  center={[12.6392, -8.0028]}
  theme="dark"
  lang="en"
  markers={places.map((place) => ({ id: place.id, point: place.location, label: place.name }))}
  lines={[{ id: 'route', points: route.geometry }]}
  position={position}
  onReady={(controller) => void controller.fit(route.geometry)}
  onMarkerPress={(marker) => console.log(marker.id)}
/>
```

- The map takes the room left by its parent, which needs a height.
- Change the props to change what it shows. To move it, use the controller: `moveTo`, `fit`, `zoomBy`, `visibleBounds`.
- `zones` draws areas: it takes the `geometry` of an isochrone or of a boundary as it is.
- The map does not read the GPS: give it the `position` your app obtained.
- The credits must stay visible. Move them with `creditsStyle`, or set `showCredits={false}` and place `OamCredits` yourself.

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

Your own picture takes the place of the dot. `size` is its longest side, 40 by default. The dot stays while the picture loads, and if it cannot be read.

## Add a search field

```tsx
<OamSearchField
  client={oam}
  near={position}
  country="ml"
  onSelect={(choice) => void map.current?.moveTo(choice.point)}
/>

<OamPlacesList places={places} openLabel="Open" closedLabel="Closed" onPress={(place) => console.log(place.name)} />
```

For a field of your own, `useOamSuggestions(oam, text, { near })` gives the same suggestions.

## Guide a driver

```tsx
const { state, route, start, stop, updatePosition } = useNavigation(oam, {
  onAnnouncement: ({ text }) => text && speak(text), // to be spoken by the phone
  onArrival: () => console.log('OK'),
});

await start({ from: [12.6392, -8.0028], destination: [12.65, -7.98], mode: 'motorcycle', lang: 'en' });

// For each GPS position: heading in degrees, speed in meters per second.
updatePosition(latitude, longitude, heading, speed);
```

`state` holds the distances, the next maneuver and the arrival time. The guidance stops when the screen closes: to keep it across screens, use `NavigationSession`, with the rules of the [SDK for JavaScript](/docs/javascript#guide-a-driver). `RouteDrive` moves along a route without a GPS, to try everything at your desk.

## Work without a network

An area holds the map and the search; new routes still need the network. Whoever runs the service [prepares the areas](/docs/offline#prepare-an-area).

```tsx
import { OfflineMaps } from '@openafricamaps/react-native/offline';

const maps = new OfflineMaps(oam);

// Once, with a network.
const [pack] = (await oam.offlinePacks()).data;
await maps.download(pack, { lang: 'en', onProgress: (done) => console.log(done) });

// Then, without a network.
const [area] = await maps.installed();
const streets = await area.search('hopital gab', { near: position });
const pharmacies = await area.nearby(position, { category: 'pharmacie' });

<OamMap client={oam} center={area.center} mapStyle={area.style()} />;
<OamSearchField client={oam} onSelect={(choice) => console.log(choice.point)} fallback={area.suggest} />;
```

- A broken download resumes where it stopped when you call `download()` again, even after the app was closed. Each file is compared with its fingerprint.
- `area.isOlderThan(pack)` tells whether to download again.
- Call `area.close()` before `maps.delete(id)`.

## What is tested

The components, the downloads, the guidance and the offline search have automatic tests, and the example is bundled for Android and iOS. The map and a route were seen on an Android phone, in the sample Expo app OAM-Ride. The guidance on the road and the offline maps have not been tried on a phone yet, and nothing has run on an iPhone.
