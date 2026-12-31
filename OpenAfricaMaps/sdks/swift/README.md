# OpenAfricaMaps SDK for Swift

[Documentation](https://openafricamaps.vercel.app/docs/swift), in English and in French.

The whole API, turn-by-turn navigation, offline maps, a SwiftUI map, a search field and adapters for apps written for Google Maps or Mapbox.

| Library | What it holds | iOS | macOS | Linux |
| :-- | :-- | :-: | :-: | :-: |
| `OpenAfricaMaps` | API client, navigation, adapters | ✓ | ✓ | ✓ |
| `OpenAfricaMapsOffline` | Downloading packs, searching in them | ✓ | ✓ | ✓ |
| `OpenAfricaMapsUI` | `OamMap`, `OamSearchField`, `OamPlacesList`, `OamCredits` | ✓ | — | — |

> **What was tested.** The first two libraries are tested on Linux and macOS. `OpenAfricaMapsUI` is compiled for iOS by the workflow `sdk-swift.yml`, but its map has not been shown on a device yet.

It needs Swift 6.2 (Xcode 26), and iOS 15.5 or macOS 12. MapLibre Native 7 asks for iOS 15.5.

`OpenAfricaMaps` has no dependency. `OpenAfricaMapsUI` brings [MapLibre Native](https://github.com/maplibre/maplibre-native). `OpenAfricaMapsOffline` uses the SQLite and CryptoKit of Apple; on Linux, install `libsqlite3-dev`, and [swift-crypto](https://github.com/apple/swift-crypto) comes along.

In Xcode, choose *Add Package Dependencies*, paste `https://github.com/openafricamaps/openafricamaps-swift` and choose *Exact Version*, `1.0.0-rc.3`. In a package:

```swift
// Package.swift: in the dependencies of the package, then of the target
.package(url: "https://github.com/openafricamaps/openafricamaps-swift", from: "1.0.0-rc.3"),
.product(name: "OpenAfricaMaps", package: "openafricamaps-swift"),
```

The current version is a trial: with `from: "1.0.0"`, Swift does not find it.

The code, the issues and the pull requests are in [openafricamaps](https://github.com/openafricamaps/openafricamaps).

iOS refuses `http://` addresses: use `https`, or set `NSAllowsLocalNetworking` for a local test.

## Calling the API

```swift
import OpenAfricaMaps

let oam = OamClient(baseUrl: URL(string: "https://maps.example.org")!, apiKey: "…")
let home = LatLng(12.6392, -8.0028)

do {
  let places = try await oam.places(category: "pharmacie", near: home)
  let trip = try await oam.directions(from: home, to: places.data[0].location, mode: .motorcycle)
  if let fallback = trip.meta.modeFallback { warnTheRider(fallback.message) }
} catch let error as OamApiError {
  print(error.code, error.requestId ?? "")
}
```

- Methods and parameters have the names of the TypeScript SDK. Every method gives `data`, `meta`, `attribution` and `requestId`.
- Positions are written latitude first. GeoJSON (`GeoLineString`, `GeoPolygon`) and `BoundingBox` keep longitude first in the JSON; `points` and `rings` give positions back.
- A request stops after 15 seconds (`timeout`). 429 and 503 are tried again twice (`maxRetries`), after the time asked by the server, 10 seconds at most.
- Without a network, the error is a `URLError`. Cancelling the task cancels the request.
- A value added to the API later, such as a new kind of manoeuvre, is kept as it is: `maneuver.type.rawValue`.

The key ends up in the app, where anyone can read it: give it only the rights the app needs.

## What it can call

| Family | Methods |
| :-- | :-- |
| Maps | `mapStyles` `mapMetadata` `styleUrl` `staticMapUrl` `pmtilesUrl` `legalUrl` `offlinePacks` `offlinePackDownloadUrl` `offlinePackSearchUrl` |
| Routes | `directions` `eta` `navigation` `matrix` `optimize` `optimizeFleet` `isochrone` `mapMatching` `nearest` |
| Places | `places` `place` `categories` `search` `autocomplete` `placesAlongRoute` `aggregatePlaces` `geocode` `geocodeBatch` `reverse` `reverseBatch` `encodePlusCode` `decodePlusCode` `validateAddress` |
| Regions | `countries` `country` `areas` `area` `localities` `locality` `geofence` `timeZone` |
| Service | `capabilities` `health` |

## Guiding a driver

```swift
var options = NavigationOptions(mode: .motorcycle, lang: "fr")
options.offRouteThresholdMeters = 45

let session = try NavigationSession(
  client: oam, destination: LatLng(12.65, -7.98), options: options)

let guide = Task {
  for await event in session.events {
    switch event {
    case .progress(let state): show(state.distanceToNextManeuverMeters, state.nextManeuver?.instruction)
    case .announcement(let call): if let text = call.text { speak(text) }
    case .rerouted(let route, _): draw(route.geometry.points)
    case .arrival: finish()
    default: break
    }
  }
}

try await session.start(home)
// For each position of Core Location: `course` and `speed`.
session.updatePosition(position, heading: heading, speed: speed)
```

`updatePosition()` can be called from any thread. Call `stop()` when the screen closes. `RouteDrive` moves along a route without a GPS, to try all this at a desk.

The rules (distances of the announcements, leaving the route, arrival) are those of the TypeScript SDK, in the [wiki](https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/docs/wiki/SDK.md).

## Showing a map

```swift
import OpenAfricaMapsUI

OamMap(
  client: oam,
  center: home,
  theme: .dark,
  lang: "fr",
  markers: places.map { OamMarker(id: $0.id, position: $0.location, label: $0.name) },
  lines: [OamLine(id: "route", points: route.geometry.points)],
  onReady: { controller in controller.fit(route.geometry.points) },
  onMarkerTap: { marker in open(marker.id) }
)
```

Change the values to change what it shows; use the controller to move the camera. `controller.maplibre` is the `MLNMapView`, for everything else.

The map does not read the GPS: pass the `position` your app gets. The credits are the OpenAfricaMaps icon and an "i", always in sight: a tap opens a window that names OpenStreetMap and the other sources, with their licences. It works without a network, in French or in English. The licence of the map data requires these credits. The guideline of the OpenStreetMap Foundation prefers its name in sight without a tap: to follow it to the letter, also show "© OpenStreetMap" in your app, on its first screen for example. If your views cover the credits, set `showCredits: false` and place `OamCredits` yourself.

### Icons on the markers

```swift
markers: [
  OamMarker(id: "moto", position: LatLng(12.65, -8.0), label: "Awa", color: "#0F766E", icon: .motorcycle),
  OamMarker(id: "shop", position: LatLng(12.64, -8.01), icon: .image(named: "logo", size: 48)),
]
```

The names are `motorcycle`, `bicycle`, `car`, `bus`, `truck`, `shop`, `market`, `restaurant`, `hotel`, `home`, `pharmacy`, `hospital`, `school`, `bank`, `fuel`, `garage`, `package`, `person`, `flag`, `star`. The icon is drawn inside the dot, in the `color` of the marker; it turns dark on a light colour.

Write them `.shop`. Your own picture, from the asset catalog or from its `Data` with `.image(data, size: 48)`, takes the place of the dot. `size` is its longest side, 40 by default. The dot stays if the picture cannot be read.

```swift
OamSearchField("Où allez-vous ?", client: oam, near: position, country: "ml") { choice in
  controller.moveTo(choice.position)
}

OamPlacesList(places: places, openLabel: "Ouvert", closedLabel: "Fermé") { place in open(place.id) }
```

For a search field of your own, `OamSuggester` holds the same logic without any view.

## Working without a network

A pack holds the map and the search of an area; routes still need the network. The operator of the API builds the packs.

```swift
import OpenAfricaMapsOffline

let folder = try FileManager.default.url(
  for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
let maps = OfflineMaps(client: oam, directory: folder)

// Once, with a network.
if let pack = try await oam.offlinePacks().data.first {
  _ = try await maps.download(pack, lang: "fr") { done in show(done) }
}

// Then without one.
let area = maps.installed()[0]
OamMap(client: oam, center: area.pack.bbox.center, style: try? area.style())
try area.search("hopital gab", near: position)
try area.nearby(position, category: "pharmacie")
OamSearchField(client: oam, fallback: area.suggest) { choice in go(choice) }
```

- Cancel the task to stop. A cut download goes on where it stopped when you call `download()` again, and each file is checked against its SHA-256 fingerprint.
- The download runs while the app does; it is not a background transfer of iOS.
- `area.isOlder(than: pack)` says when to download again. The previous version works until the new one is complete.
- The first pack also brings the letters of the map, about 3 MB, which the others share.
- Call `area.close()` before `maps.delete(id)`.

## Coming from Google Maps or Mapbox

`GoogleMapsAdapter` and `MapboxAdapter` answer with the JSON of their web services:

```swift
let google = GoogleMapsAdapter(client: oam)
let json = try await google.directions(origin: home, destination: work, language: "fr")
let line = json["routes"][0]["overview_polyline"]["points"].string  // encoded, as Google does
```

- Google: `geocode` `reverseGeocode` `placeAutocomplete` `nearbySearch` `placeDetails` `validateAddress` `directions` `distanceMatrix` `timezone` `staticMapUrl`.
- Mapbox: `forwardGeocode` `reverseGeocode` `getDirections` `getMatrix` `getOptimization` `getIsochrone`.

They hold the common fields, not every one of the original services. `json.data()` gives the bytes for a decoder you already have.

## Working on this package

On a Mac or on Linux, from `sdks/swift`:

```bash
swift test
OAM_URL=http://localhost:3005 swift test --filter Live   # reads a running service that holds Mali
```

Some tests read files of the other packages, so run them inside the repository:

- the requests of every method are compared with those of `sdks/sdk`, and a method missing here fails the tests;
- the adapters are compared with those of `sdks/sdk`; after a change there, run `Tests/OpenAfricaMapsTests/Fixtures/record-adapters.mjs` again;
- `NavigationParityTests` replays the 46 drives recorded for the Flutter package from the TypeScript engine, and expects the same events, one by one. When that engine changes, bring the change to `Sources/OpenAfricaMaps/Navigation`.

Swift Package Manager wants `Package.swift` at the root of a repository. At each release, `release.yml` copies this folder and the version tag to [openafricamaps-swift](https://github.com/openafricamaps/openafricamaps-swift): change nothing there by hand.

## Licence

Apache-2.0. The map data has its own licences: see `/legal` on your server.
