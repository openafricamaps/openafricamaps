# OpenAfricaMaps SDK for Flutter

> The whole API, the map, the search, the guidance and maps without a network.

## Where it works

| | Android | iOS | Web | Desktop |
| :--- | :--- | :--- | :--- | :--- |
| API calls, guidance | Yes | Yes | Yes | Yes |
| `OamMap` map | Yes | Yes | Yes | No |
| Search field, list of places | Yes | Yes | Yes | Yes |
| Map without a network | Yes | Yes | No | Search only |

The map does not show in a Windows, Mac or Linux app: the engine it uses does not exist for these systems. iOS has not been tried on a real device yet.

## Install

Add the SDK, then run `flutter pub get`:

```yaml
# pubspec.yaml
dependencies:
  openafricamaps: ^1.0.0-rc.3
```

On Android, the map needs `minSdk = 24` and Java 21. A published app refuses `http://` addresses: use `https`, or `android:usesCleartextTraffic="true"` for a local test.

```dart
import 'package:openafricamaps/openafricamaps.dart';

final oam = OamClient(
  baseUrl: 'https://maps.example.org',
  apiKey: 'your-public-key',
);
```

## Call the API

```dart
try {
  final places = await oam.places(category: 'pharmacie', near: const GeoPoint(12.6392, -8.0028));
  print(places.data.first.name);
} on OamApiException catch (error) {
  print('${error.code} ${error.requestId}');
}
```

See [the methods](/docs/sdks#the-methods). Each one has its example in the page of its API. A request stops after 15 seconds. Without a network, you get the exceptions of the `http` package: `ClientException` or `TimeoutException`.

## Display the map

```dart
OamMap(
  client: oam,
  center: const GeoPoint(12.6392, -8.0028),
  theme: OamMapTheme.dark,
  lang: 'en',
  markers: [
    for (final place in places)
      OamMarker(id: place.id, point: place.location, label: place.name),
  ],
  lines: [OamLine(id: 'route', points: route.points)],
  onReady: (controller) => controller.fit(route.points),
  onMarkerTap: (marker) => print(marker.id),
)
```

To change what it shows, rebuild the widget. To move it, use the controller: `moveTo`, `fit`. The map does not read the GPS: give it the `position` your app obtained, with `geolocator` for example.

The credits must stay visible: a tap on them opens a window with the sources and their licenses. If your buttons hide them, set `showCredits: false` and place `OamCredits` yourself.

### Icons on the markers

```dart
markers: [
  OamMarker(id: 'moto', point: const GeoPoint(12.65, -8.0), label: 'Awa', color: const Color(0xFF0F766E), icon: OamIcon.motorcycle),
  OamMarker(id: 'shop', point: const GeoPoint(12.64, -8.01), icon: OamIcon.image(const AssetImage('assets/logo.png'), size: 48)),
],
```

The names are `motorcycle`, `bicycle`, `car`, `bus`, `truck`, `shop`, `market`, `restaurant`, `hotel`, `home`, `pharmacy`, `hospital`, `school`, `bank`, `fuel`, `garage`, `package`, `person`, `flag`, `star`. The icon is drawn inside the dot, in the `color` of the marker; it turns dark on a light colour.

Write them `OamIcon.shop`. Your own picture takes the place of the dot. `size` is its longest side, 40 by default. The dot stays while the picture loads, and if it cannot be read.

## Add a search field

```dart
OamSearchField(
  client: oam,
  near: const GeoPoint(12.6392, -8.0028),
  country: 'ml',
  onSelected: (choice) => controller.moveTo(choice.point),
)
```

```dart
OamPlacesList(
  places: places,
  openLabel: 'Open',
  closedLabel: 'Closed',
  onTap: (place) => print(place.name),
)
```

Both take the colors of your theme.

## Guide a driver

```dart
final session = NavigationSession(
  oam,
  destination: const GeoPoint(12.65, -7.98),
  options: const NavigationOptions(mode: TransportMode.motorcycle, lang: 'en'),
);

session.events.listen((event) {
  switch (event) {
    case ProgressEvent(:final state):
      print(state.nextManeuver?.instruction);
    case AnnouncementEvent(:final text?):
      print(text); // to be spoken by flutter_tts
    case ReroutedEvent(:final route):
      print(route.points.length);
    case ArrivalEvent():
      print('Arrived');
    default:
  }
});

await session.start(const GeoPoint(12.6392, -8.0028));
```

For each GPS position, call `session.updatePosition(position, heading: heading, speed: speed)`, with the heading in degrees and the speed in meters per second. Call `dispose()` when the screen closes. The rules are those of the [SDK for JavaScript](/docs/javascript#guide-a-driver): a test replays 46 trips on both and compares each event.

`RouteDrive` moves along a route without a GPS, to try everything at your desk.

## Work without a network

`OfflineMaps` downloads a whole city, then displays it and searches in it. See [the guide](/docs/offline#in-a-flutter-app).

## On the web

- The map engine comes from the unpkg site. To serve it yourself, copy the `dist` folder of `maplibre-gl` 6.16.0 to `web/maplibre/` and call `OamMap.webEngineFolder('maplibre')` before `runApp`.
- Wrap the buttons placed over the map in a `PointerInterceptor`, otherwise the map receives their clicks.
- The service must accept your site: that is the `CORS_ORIGIN` setting.
