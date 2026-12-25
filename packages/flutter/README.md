# openafricamaps

Flutter SDK of OpenAfricaMaps: the whole API, a map widget and turn-by-turn navigation.

| | Android | iOS | Web | Desktop |
| :-- | :-: | :-: | :-: | :-: |
| API client, navigation | ✓ | ✓ | ✓ | ✓ |
| `OamMap` | ✓ | ✓ | ✓ | — |

Not published on pub.dev yet. Point to the folder:

```yaml
dependencies:
  openafricamaps:
    path: ../OpenAfricaMaps/packages/flutter
```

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

The map does not read the GPS: pass the `position` your app gets, from `geolocator` for example. The credits must stay visible. If your widgets cover them, set `showCredits: false` and place `OamCredits` yourself.

On the web:

- the map engine comes from the unpkg CDN. To serve it yourself, copy the `dist` folder of `maplibre-gl` 6.16.0 into `web/maplibre/` and call `OamMap.webEngineFolder('maplibre')` before `runApp`;
- wrap the widgets laid over the map in a `PointerInterceptor`, or the map receives their taps;
- `onLongPress` is a double click;
- the API must accept your site: see `CORS_ORIGIN`.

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

The rules (distances of the announcements, leaving the route, arrival) are those of the TypeScript SDK, in the [wiki](../../docs/wiki/SDK.md).

## Working on this package

```bash
flutter analyze
flutter test
flutter test test/live_test.dart --dart-define=OAM_URL=http://localhost:3005   # reads a running service that holds Mali
node tool/record-navigation.mjs                                                # after a change to the TypeScript navigation
```

`test/navigation_parity_test.dart` replays 46 drives recorded from the TypeScript engine and expects the same events, one by one. When the TypeScript engine changes, record them again and bring the change to `lib/src/navigation.dart`.
