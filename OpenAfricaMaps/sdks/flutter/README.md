# OpenAfricaMaps SDK for Flutter

[Documentation](https://openafricamaps.vercel.app/docs/flutter), in English and in French.

The whole API, a map widget, turn-by-turn navigation, offline maps, a search field and adapters for apps written for Google Maps or Mapbox.

| | Android | iOS | Web | Desktop |
| :-- | :-: | :-: | :-: | :-: |
| API client, navigation | ✓ | ✓ | ✓ | ✓ |
| `OamMap` | ✓ | ✓ | ✓ | — |
| Offline map and search | ✓ | ✓ | — | search only |
| `OamSearchField`, `OamPlacesList` | ✓ | ✓ | ✓ | ✓ |

iOS has not been tried on a real device yet.

```yaml
# pubspec.yaml
dependencies:
  openafricamaps: ^1.0.0-rc.3
```

Then run `flutter pub get`.

On Android, the map needs `minSdk = 24` and Java 21. Release builds refuse `http://` addresses: use `https`, or set `android:usesCleartextTraffic="true"` for a local test.

## Calling the API

```dart
final oam = OamClient(baseUrl: 'https://maps.example.org', apiKey: '…');

try {
  final places = await oam.places(category: 'pharmacie', near: const GeoPoint(12.6392, -8.0028));
  final trip = await oam.directions(
    from: const GeoPoint(12.6392, -8.0028),
    to: places.data.first.location,
    mode: TransportMode.motorcycle,
  );
  if (trip.meta.modeFallback != null) warnTheRider();
} on OamApiException catch (error) {
  print('${error.code} ${error.requestId}');
}
```

Methods have the names of the TypeScript SDK. A request stops after 15 seconds (`timeout`); 429 and 503 are tried again twice (`maxRetries`). Without a network, the exceptions are those of the `http` package: `ClientException` and `TimeoutException`.

The key ends up in the app, where anyone can read it: give it only the rights the app needs.

## What it can call

| Family | Methods |
| :-- | :-- |
| Maps | `mapStyles` `mapMetadata` `styleUrl` `staticMapUrl` `pmtilesUrl` `offlinePacks` |
| Routes | `directions` `eta` `navigation` `matrix` `optimize` `optimizeFleet` `isochrone` `mapMatching` `nearest` |
| Places | `places` `place` `categories` `search` `autocomplete` `placesAlongRoute` `aggregatePlaces` `geocode` `geocodeBatch` `reverse` `reverseBatch` `encodePlusCode` `decodePlusCode` `validateAddress` |
| Regions | `countries` `country` `areas` `area` `localities` `locality` `geofence` `timeZone` |
| Service | `capabilities` `health` |

## Showing a map

```dart
OamMap(
  client: oam,
  center: const GeoPoint(12.6392, -8.0028),
  theme: OamMapTheme.dark,
  lang: 'fr',
  markers: [for (final place in places) OamMarker(id: place.id, point: place.location, label: place.name)],
  lines: [OamLine(id: 'route', points: route.points)],
  onReady: (controller) => controller.fit(route.points),
  onMarkerTap: (marker) => open(marker.id),
)
```

Rebuild the widget to change what it shows; use the controller to move the camera. `controller.maplibre` gives access to everything else in [maplibre_gl](https://pub.dev/packages/maplibre_gl).

The map does not read the GPS: pass the `position` your app gets, from `geolocator` for example. The credits are the OpenAfricaMaps icon and an "i", always in sight: a tap opens a window that names OpenStreetMap and the other sources, with their licences. It works without a network, in French or in English. The licence of the map data requires these credits. The guideline of the OpenStreetMap Foundation prefers its name in sight without a tap: to follow it to the letter, also show "© OpenStreetMap" in your app, on its first screen for example. If your widgets cover the credits, set `showCredits: false` and place `OamCredits` yourself.

On the web:

- the map engine comes from the unpkg CDN. To serve it yourself, copy the `dist` folder of `maplibre-gl` 6.16.0 into `web/maplibre/` and call `OamMap.webEngineFolder('maplibre')` before `runApp`;
- wrap the widgets laid over the map in a `PointerInterceptor`, or the map receives their taps;
- `onLongPress` is a double click;
- the API must accept your site: see `CORS_ORIGIN`.

### Icons on the markers

```dart
markers: [
  OamMarker(id: 'moto', point: const GeoPoint(12.65, -8.0), label: 'Awa', color: const Color(0xFF0F766E), icon: OamIcon.motorcycle),
  OamMarker(id: 'shop', point: const GeoPoint(12.64, -8.01), icon: OamIcon.image(const AssetImage('assets/logo.png'), size: 48)),
],
```

The names are `motorcycle`, `bicycle`, `car`, `bus`, `truck`, `shop`, `market`, `restaurant`, `hotel`, `home`, `pharmacy`, `hospital`, `school`, `bank`, `fuel`, `garage`, `package`, `person`, `flag`, `star`. The icon is drawn inside the dot, in the `color` of the marker; it turns dark on a light colour.

Write them `OamIcon.shop`. Your own picture, any `ImageProvider`, takes the place of the dot. `size` is its longest side, 40 by default. The dot stays while the picture loads, and if it cannot be read. On the web, a picture of another site must allow yours (CORS).

## Searching and listing places

```dart
OamSearchField(
  client: oam,
  near: position,
  country: 'ml',
  onSelected: (choice) => controller.moveTo(choice.point),
)

OamPlacesList(places: places, openLabel: 'Ouvert', closedLabel: 'Fermé', onTap: open)
```

Both follow the theme of your app.

## Working without a network

On Android and iOS. A pack holds the map and the search of an area; routes still need the network. The operator of the API builds the packs.

```dart
import 'package:openafricamaps/offline.dart';
import 'package:path_provider/path_provider.dart';

final maps = OfflineMaps(oam, await getApplicationDocumentsDirectory());

// Once, with a network.
final pack = (await oam.offlinePacks()).data.first;
await maps.download(pack, lang: 'fr', onProgress: (done) => show(done));

// Then without one.
final area = maps.installed().first;
OamMap(client: oam, center: area.pack.bounds.center, style: area.style());
area.search('hopital gab', near: position);
area.nearby(position, category: 'pharmacie');
OamSearchField(client: oam, onSelected: go, fallback: area.suggest);
```

- A cut download goes on where it stopped when you call `download()` again, and each file is checked against its fingerprint.
- `area.isOlderThan(pack)` says when to download again. The previous version works until the new one is complete.
- The first pack also brings the letters of the map, about 3 MB, which the others share.
- Call `area.close()` before `maps.delete(id)`.

This library does not compile for the web: import it only in code the web does not use.

## Coming from Google Maps or Mapbox

`GoogleMapsAdapter` and `MapboxAdapter` answer with the JSON of their web services, so the code that reads it does not change:

```dart
final google = GoogleMapsAdapter(oam);
final json = await google.directions(origin: from, destination: to, language: 'fr');
final line = json['routes'][0]['overview_polyline']['points']; // encoded, as Google does
```

- Google: `geocode` `reverseGeocode` `placeAutocomplete` `nearbySearch` `placeDetails` `validateAddress` `directions` `distanceMatrix` `timezone` `staticMapUrl`.
- Mapbox: `forwardGeocode` `reverseGeocode` `getDirections` `getMatrix` `getOptimization` `getIsochrone`.

They hold the common fields, not every one of the original services.

## Guiding a driver

```dart
final session = NavigationSession(
  oam,
  destination: const GeoPoint(12.65, -7.98),
  options: const NavigationOptions(mode: TransportMode.motorcycle, lang: 'fr'),
);

session.events.listen((event) {
  switch (event) {
    case ProgressEvent(:final state):
      show(state.distanceToNextManeuverMeters, state.nextManeuver?.instruction);
    case AnnouncementEvent(:final text?):
      speak(text);
    case ReroutedEvent(:final route):
      draw(route.points);
    case ArrivalEvent():
      finish();
    default:
  }
});

await session.start(const GeoPoint(12.6392, -8.0028));
// For each GPS position: heading in degrees, speed in m/s.
session.updatePosition(position, heading: heading, speed: speed);
```

Call `dispose()` when the screen closes. `RouteDrive` moves along a route without a GPS, to try all this at a desk.

The rules (distances of the announcements, leaving the route, arrival) are those of the TypeScript SDK, in the [wiki](https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/docs/wiki/SDK.md).

## Working on this package

```bash
flutter analyze
flutter test
flutter test test/live_test.dart --dart-define=OAM_URL=http://localhost:3005   # reads a running service that holds Mali
node tool/record-navigation.mjs                                                # after a change to the TypeScript navigation
```

`test/navigation_parity_test.dart` replays 46 drives recorded from the TypeScript engine and expects the same events, one by one. When the TypeScript engine changes, record them again and bring the change to `lib/src/navigation.dart`.
