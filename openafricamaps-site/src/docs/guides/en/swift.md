# OpenAfricaMaps SDK for Swift

> The whole API, the guidance and offline maps, with a map and a search field for SwiftUI.

## Three libraries

| | What it holds | iOS | macOS | Linux |
| :--- | :--- | :--- | :--- | :--- |
| `OpenAfricaMaps` | The API, the guidance, the Google Maps and Mapbox adapters | Yes | Yes | Yes |
| `OpenAfricaMapsOffline` | Downloading areas, searching in them | Yes | Yes | Yes |
| `OpenAfricaMapsUI` | `OamMap`, `OamSearchField`, `OamPlacesList`, `OamCredits` | Yes | No | No |

It needs Swift 6.2, so Xcode 26, and iOS 15.5 or macOS 12.

## Install

In Xcode, choose **Add Package Dependencies**, paste `https://github.com/openafricamaps/openafricamaps-swift` and choose **Exact Version**, `1.0.0-rc.3`. In a package:

```swift
// Package.swift: in the dependencies of the package, then of the target
.package(url: "https://github.com/openafricamaps/openafricamaps-swift", from: "1.0.0-rc.3"),
.product(name: "OpenAfricaMaps", package: "openafricamaps-swift"),
```

The current version is a trial: with `from: "1.0.0"`, Swift does not find it.

iOS refuses `http://` addresses: use `https`, or set `NSAllowsLocalNetworking` for a local test.

## Call the API

```swift
import OpenAfricaMaps

let oam = OamClient(baseUrl: URL(string: "https://maps.example.org")!, apiKey: "your-public-key")
let home = LatLng(12.6392, -8.0028)

do {
  let places = try await oam.places(category: "pharmacie", near: home)
  let trip = try await oam.directions(from: home, to: places.data[0].location, mode: .motorcycle)
  print(trip.data.routes[0].durationSeconds)
} catch let error as OamApiError {
  print(error.code, error.requestId ?? "")
}
```

Without a network, the error is a `URLError`. Cancelling the task cancels the request. See [the methods](/docs/sdks#the-methods).

## Display the map

```swift
import OpenAfricaMapsUI

OamMap(
  client: oam,
  center: home,
  theme: .dark,
  lang: "en",
  markers: places.map { OamMarker(id: $0.id, position: $0.location, label: $0.name) },
  lines: [OamLine(id: "route", points: route.geometry.points)],
  onReady: { controller in controller.fit(route.geometry.points) },
  onMarkerTap: { marker in print(marker.id) }
)
```

To change what it shows, change the values. To move it, use the controller. `controller.maplibre` is the `MLNMapView`, for everything else.

The map does not read the GPS: give it the `position` your app obtained. The credits must stay visible: if your views cover them, set `showCredits: false` and place `OamCredits` yourself.

### Icons on the markers

```swift
markers: [
  OamMarker(id: "moto", position: LatLng(12.65, -8.0), label: "Awa", color: "#0F766E", icon: .motorcycle),
  OamMarker(id: "shop", position: LatLng(12.64, -8.01), icon: .image(named: "logo", size: 48)),
]
```

The names are `motorcycle`, `bicycle`, `car`, `bus`, `truck`, `shop`, `market`, `restaurant`, `hotel`, `home`, `pharmacy`, `hospital`, `school`, `bank`, `fuel`, `garage`, `package`, `person`, `flag`, `star`. The icon is drawn inside the dot, in the `color` of the marker; it turns dark on a light colour.

Write them `.shop`. Your own picture takes the place of the dot. `size` is its longest side, 40 by default.

## Add a search field

```swift
OamSearchField("Where to?", client: oam, near: position, country: "ml") { choice in
  controller.moveTo(choice.position)
}

OamPlacesList(places: places, openLabel: "Open", closedLabel: "Closed") { place in print(place.name) }
```

For a field of your own, `OamSuggester` holds the same logic without any view.

## Guide a driver

```swift
let session = try NavigationSession(
  client: oam, destination: LatLng(12.65, -7.98),
  options: NavigationOptions(mode: .motorcycle, lang: "en"))

let guide = Task {
  for await event in session.events {
    switch event {
    case .progress(let state): print(state.nextManeuver?.instruction ?? "")
    case .announcement(let call): if let text = call.text { speak(text) } // to be spoken by the phone
    case .rerouted(let route, _): print(route.geometry.points.count)
    case .arrival: print("OK")
    default: break
    }
  }
}

try await session.start(home)
// For each GPS position: heading in degrees, speed in meters per second.
session.updatePosition(position, heading: heading, speed: speed)
```

`updatePosition()` can be called from any thread. Call `stop()` when the screen closes. The rules are those of the [SDK for JavaScript](/docs/javascript#guide-a-driver). `RouteDrive` moves along a route without a GPS, to try everything at your desk.

## Work without a network

An area holds the map and the search; new routes still need the network. Whoever runs the service [prepares the areas](/docs/offline#prepare-an-area).

```swift
import OpenAfricaMapsOffline

let folder = try FileManager.default.url(
  for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
let maps = OfflineMaps(client: oam, directory: folder)

// Once, with a network.
if let pack = try await oam.offlinePacks().data.first {
  _ = try await maps.download(pack, lang: "en") { done in print(done) }
}

// Then, without a network.
let area = maps.installed()[0]
let streets = try area.search("hopital gab", near: position)
let pharmacies = try area.nearby(position, category: "pharmacie")

// In the interface:
OamMap(client: oam, center: area.pack.bbox.center, style: try? area.style())
OamSearchField(client: oam, fallback: area.suggest) { choice in print(choice.position) }
```

- A broken download resumes where it stopped when you call `download()` again. It runs while the app does, not in the background.
- `area.isOlder(than: pack)` tells whether to download again.
- Call `area.close()` before `maps.delete(id)`.

## Move from Google Maps or Mapbox

`GoogleMapsAdapter` and `MapboxAdapter` answer with the original JSON. See [the whole method](/docs/migrate).

```swift
let google = GoogleMapsAdapter(client: oam)
let json = try await google.directions(origin: home, destination: work, language: "en")
let line = json["routes"][0]["overview_polyline"]["points"].string
```

## What is tested

The API, the guidance and the offline search are tested on Linux and macOS. The map is compiled for iOS, but has not been shown on a device yet.
