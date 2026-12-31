# OpenAfricaMaps SDK for Kotlin

[Documentation](https://openafricamaps.vercel.app/docs/kotlin), in English and in French.

Two libraries:

| | For | Holds |
| :-- | :-- | :-- |
| `openafricamaps` | Android, or a server (Java 11) | the whole API, turn-by-turn navigation, adapters for code written for Google Maps or Mapbox |
| `openafricamaps-android` | Android 6 (API 23) and later, Jetpack Compose | the first one, plus a map, a search field, a list of places and offline maps |

Both are on [Maven Central](https://central.sonatype.com/namespace/io.github.openafricamaps):

```kotlin
// settings.gradle.kts of your app
dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
    }
}

// build.gradle.kts of a module
dependencies {
    implementation("io.github.openafricamaps:openafricamaps-android:1.0.0-rc.3") // or :openafricamaps:1.0.0-rc.3
}
```

The app needs Kotlin 2.3 and `compileSdk` 35, or later. The minimum of API 23 comes from the map engine and from the SQLite of the offline search.

Android refuses `http://` addresses: use `https`, or set `android:usesCleartextTraffic="true"` for a local test.

## Calling the API

```kotlin
val oam = OamClient("https://maps.example.org", apiKey = "…")

try {
    val places = oam.places(category = "pharmacie", near = GeoPoint(12.6392, -8.0028))
    val trip = oam.directions(
        from = GeoPoint(12.6392, -8.0028),
        to = places.data.first().location,
        mode = TransportMode.MOTORCYCLE,
    )
    if (trip.meta.modeFallback != null) warnTheRider()
} catch (error: OamApiException) {
    println("${error.code} ${error.requestId}")
} catch (error: IOException) {
    println("No network, or too slow")
}
```

Methods are `suspend` functions with the names of the TypeScript SDK; those that end in `Url` only build an address. A request stops after 15 seconds (`timeout`); 429 and 503 are tried again twice (`maxRetries`). Cancelling the coroutine stops the request. A field this version does not know is ignored.

The key ends up in the app, where anyone can read it: give it only the rights the app needs.

## What it can call

| Family | Methods |
| :-- | :-- |
| Maps | `mapStyles` `mapMetadata` `styleUrl` `staticMapUrl` `pmtilesUrl` `offlinePacks` `offlinePackDownloadUrl` `offlinePackSearchUrl` `legalUrl` |
| Routes | `directions` `eta` `navigation` `matrix` `optimize` `optimizeFleet` `isochrone` `mapMatching` `nearest` |
| Places | `places` `place` `categories` `search` `autocomplete` `placesAlongRoute` `aggregatePlaces` `geocode` `geocodeBatch` `reverse` `reverseBatch` `encodePlusCode` `decodePlusCode` `validateAddress` |
| Regions | `countries` `country` `areas` `area` `localities` `locality` `geofence` `timeZone` |
| Service | `capabilities` `health` |

## Showing a map

```kotlin
var map by remember { mutableStateOf<OamMapController?>(null) }

OamMap(
    client = oam,
    center = GeoPoint(12.6392, -8.0028),
    modifier = Modifier.fillMaxSize(),
    theme = if (isSystemInDarkTheme()) OamMapTheme.DARK else OamMapTheme.LIGHT,
    lang = "fr",
    markers = places.map { OamMarker(it.id, it.location, it.name) },
    lines = listOf(OamLine("route", route.points)),
    onReady = {
        map = it
        it.fit(route.points)
    },
    onMarkerTap = { open(it.id) },
)
```

Recompose to change what it shows; use the controller to move the camera. `controller.maplibre` gives access to everything else in [MapLibre Native](https://maplibre.org/maplibre-native/android/api/).

### Icons on the markers

```kotlin
val logo = ImageBitmap.imageResource(R.drawable.logo)

OamMap(
    client = oam,
    center = GeoPoint(12.6392, -8.0028),
    markers = listOf(
        OamMarker("moto", GeoPoint(12.65, -8.0), "Awa", Color(0xFF0F766E), OamIcon.Motorcycle),
        OamMarker("shop", GeoPoint(12.64, -8.01), icon = OamIcon.Picture(logo, size = 48f)),
    ),
)
```

The names are `Motorcycle`, `Bicycle`, `Car`, `Bus`, `Truck`, `Shop`, `Market`, `Restaurant`, `Hotel`, `Home`, `Pharmacy`, `Hospital`, `School`, `Bank`, `Fuel`, `Garage`, `Package`, `Person`, `Flag`, `Star`. The icon is drawn inside the dot, in the `color` of the marker; it turns dark on a light colour.

They are the values of `OamIcon`. Your own picture takes the place of the dot. `size` is its longest side, 40 by default. Keep it from one composition to the next, as `imageResource` does.

The map does not read the GPS: pass the `position` your app gets. MapLibre still adds the two location permissions to your manifest; without a use for them, take them out:

```xml
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" tools:node="remove" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" tools:node="remove" />
```

The credits are the OpenAfricaMaps icon and an "i", always in sight: a tap opens a window that names OpenStreetMap and the other sources, with their licences. It works without a network, in French or in English. The licence of the map data requires these credits. The guideline of the OpenStreetMap Foundation prefers its name in sight without a tap: to follow it to the letter, also show "© OpenStreetMap" in your app, on its first screen for example. If your widgets cover the credits, set `showCredits = false` and place `OamCredits` yourself.

## Searching and listing places

```kotlin
OamSearchField(
    client = oam,
    near = position,
    country = "ml",
    placeholder = { Text("Rechercher") },
    onSelected = { map?.moveTo(it.point) },
)

OamPlacesList(places, openLabel = "Ouvert", closedLabel = "Fermé", onClick = ::open)
```

Both follow the `MaterialTheme` of your app.

## Working without a network

A pack holds the map and the search of an area; routes still need the network. The operator of the API builds the packs.

```kotlin
val maps = OfflineMaps(oam, context.noBackupFilesDir)

// Once, with a network.
val pack = oam.offlinePacks().data.first()
maps.download(pack, lang = "fr") { done -> progress = done }

// Then without one.
val area = maps.installed().first()
val style = area.style()
area.search("hopital gab", near = position)
area.nearby(position, category = "pharmacie")

// In the interface:
OamMap(client = oam, center = area.pack.bbox.center, style = style)
OamSearchField(client = oam, onSelected = ::go, fallback = area::suggest)
```

- A cut download goes on where it stopped when you call `download()` again, and each file is checked against its fingerprint. Cancel the coroutine to stop it.
- `area.isOlderThan(pack)` says when to download again. The previous version works until the new one is complete.
- The first pack also brings the letters of the map, about 3 MB, which the others share.
- Call `area.close()` before `maps.delete(id)`.
- The search brings its own SQLite: the one of Android cannot read these files.

## Coming from Google Maps or Mapbox

`GoogleMapsAdapter` and `MapboxAdapter` answer with the JSON of their web services, so the code that reads it does not change:

```kotlin
val google = GoogleMapsAdapter(oam)
val json = google.directions(origin = from, destination = to, language = "fr")
```

- Google: `geocode` `reverseGeocode` `placeAutocomplete` `nearbySearch` `placeDetails` `validateAddress` `directions` `distanceMatrix` `timezone` `staticMapUrl`.
- Mapbox: `forwardGeocode` `reverseGeocode` `getDirections` `getMatrix` `getOptimization` `getIsochrone`.

They hold the common fields, not every one of the original services.

## Guiding a driver

```kotlin
val session = NavigationSession(
    oam,
    destination = GeoPoint(12.65, -7.98),
    scope = viewModelScope,
    options = NavigationOptions(mode = TransportMode.MOTORCYCLE, lang = "fr"),
)

viewModelScope.launch {
    session.events.collect { event ->
        when (event) {
            is NavigationEvent.Progress ->
                show(event.state.distanceToNextManeuverMeters, event.state.nextManeuver?.instruction)
            is NavigationEvent.Announcement -> event.text?.let(::speak)
            is NavigationEvent.Rerouted -> draw(event.route.points)
            is NavigationEvent.Arrival -> finish()
            else -> Unit
        }
    }
}

session.start(GeoPoint(12.6392, -8.0028))
// For each GPS position: heading in degrees, speed in m/s.
session.updatePosition(position, heading = heading, speed = speed)
```

Call `stop()` to give up the trip. `RouteDrive` moves along a route without a GPS, to try all this at a desk.

The rules (distances of the announcements, leaving the route, arrival) are those of the TypeScript SDK, in the [wiki](https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/docs/wiki/SDK.md).

## Working on this package

It needs Java 21 and the Android SDK (`ANDROID_HOME`). The wrapper brings Gradle.

```bash
./gradlew build                                        # compiles, lint, unit tests
OAM_URL=http://localhost:3005 ./gradlew test           # also reads a running service that holds Mali; OAM_KEY if it wants a key
./gradlew :openafricamaps-android:connectedDebugAndroidTest   # the map itself, on a device or an emulator
./gradlew publishAllPublicationsToStagingRepository    # writes what would be published to build/staging
```

Two tests keep this package in step with the others: one reads `sdks/sdk/src/client.ts` and fails when a method is missing here; the other replays the 46 drives of `sdks/flutter/test/fixtures/navigation_drives.json`, recorded from the TypeScript engine, and expects the same events, one by one. When the TypeScript engine changes, record them again and bring the change to `NavigationSession.kt`.

`./gradlew publishToMavenCentral` uploads a release and waits for a person to confirm it on central.sonatype.com. It needs `mavenCentralUsername`, `mavenCentralPassword` and `signingInMemoryKey` as Gradle properties, never in this repository.
