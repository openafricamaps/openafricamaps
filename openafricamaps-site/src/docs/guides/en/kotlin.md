# OpenAfricaMaps SDK for Kotlin

> The whole API for Android and Java servers, with a map, a search field and offline maps for Jetpack Compose.

## Two libraries

| | For | What it holds |
| :--- | :--- | :--- |
| `openafricamaps` | Android, or a server with Java 11 | The whole API, the guidance, the Google Maps and Mapbox adapters |
| `openafricamaps-android` | Android 6 or later, with Jetpack Compose | The first one, plus the map, the search field, the list of places and offline maps |

## Install

The two libraries are on [Maven Central](https://central.sonatype.com/namespace/io.github.openafricamaps). In your project:

```kotlin
// settings.gradle.kts
dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
    }
}

// build.gradle.kts
dependencies {
    implementation("io.github.openafricamaps:openafricamaps-android:1.0.0-rc.3")
}
```

On a server, use `io.github.openafricamaps:openafricamaps:1.0.0-rc.3` instead. An Android app needs Kotlin 2.3 and `compileSdk` 35, or later. Android refuses `http://` addresses: use `https`, or `android:usesCleartextTraffic="true"` for a local test.

## Call the API

```kotlin
val oam = OamClient("https://maps.example.org", apiKey = "your-public-key")

try {
    val places = oam.places(category = "pharmacie", near = GeoPoint(12.6392, -8.0028))
    val trip = oam.directions(
        from = GeoPoint(12.6392, -8.0028),
        to = places.data.first().location,
        mode = TransportMode.MOTORCYCLE,
    )
    println(trip.data.routes.first().durationSeconds)
} catch (error: OamApiException) {
    println("${error.code} ${error.requestId}")
} catch (error: IOException) {
    println("No network, or too slow")
}
```

The methods are `suspend` functions, except those that end in `Url`, which only build an address. Cancelling the coroutine stops the request. See [the methods](/docs/sdks#the-methods).

## Display the map

```kotlin
var map by remember { mutableStateOf<OamMapController?>(null) }

OamMap(
    client = oam,
    center = GeoPoint(12.6392, -8.0028),
    modifier = Modifier.fillMaxSize(),
    theme = if (isSystemInDarkTheme()) OamMapTheme.DARK else OamMapTheme.LIGHT,
    lang = "en",
    markers = places.map { OamMarker(it.id, it.location, it.name) },
    lines = listOf(OamLine("route", route.points)),
    onReady = {
        map = it
        it.fit(route.points)
    },
    onMarkerTap = { println(it.id) },
)
```

To change what it shows, recompose. To move it, use the controller. `controller.maplibre` gives access to everything else in MapLibre Native.

The credits must stay visible: if your buttons cover them, set `showCredits = false` and place `OamCredits` yourself. The map does not read the GPS: give it the `position` your app obtained. MapLibre still adds the two location permissions to your app; without a use for them, take them out of the manifest:

```xml
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" tools:node="remove" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" tools:node="remove" />
```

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

They are the values of `OamIcon`. Your own picture takes the place of the dot. `size` is its longest side, 40 by default.

## Add a search field

```kotlin
OamSearchField(
    client = oam,
    near = position,
    country = "ml",
    placeholder = { Text("Where to?") },
    onSelected = { map?.moveTo(it.point) },
)

OamPlacesList(places, openLabel = "Open", closedLabel = "Closed", onClick = { println(it.name) })
```

Both follow the `MaterialTheme` of your app.

## Guide a driver

```kotlin
val session = NavigationSession(
    oam,
    destination = GeoPoint(12.65, -7.98),
    scope = viewModelScope,
    options = NavigationOptions(mode = TransportMode.MOTORCYCLE, lang = "en"),
)

viewModelScope.launch {
    session.events.collect { event ->
        when (event) {
            is NavigationEvent.Progress -> println(event.state.nextManeuver?.instruction)
            is NavigationEvent.Announcement -> event.text?.let(::speak) // to be spoken by the phone
            is NavigationEvent.Rerouted -> println(event.route.points.size)
            is NavigationEvent.Arrival -> println("OK")
            else -> Unit
        }
    }
}

session.start(GeoPoint(12.6392, -8.0028))
// For each GPS position: heading in degrees, speed in meters per second.
session.updatePosition(position, heading = heading, speed = speed)
```

Call `stop()` to give up the trip. The rules are those of the [SDK for JavaScript](/docs/javascript#guide-a-driver). `RouteDrive` moves along a route without a GPS, to try everything at your desk.

## Work without a network

An area holds the map and the search; new routes still need the network. Whoever runs the service [prepares the areas](/docs/offline#prepare-an-area).

```kotlin
val maps = OfflineMaps(oam, context.noBackupFilesDir)

// Once, with a network.
val pack = oam.offlinePacks().data.first()
maps.download(pack, lang = "en") { done -> println(done) }

// Then, without a network.
val area = maps.installed().first()
val style = area.style()
val streets = area.search("hopital gab", near = position)
val pharmacies = area.nearby(position, category = "pharmacie")

// In the interface:
OamMap(client = oam, center = area.pack.bbox.center, style = style)
OamSearchField(client = oam, onSelected = { println(it.point) }, fallback = area::suggest)
```

- A broken download resumes where it stopped when you call `download()` again. Cancel the coroutine to stop it.
- `area.isOlderThan(pack)` tells whether to download again.
- Call `area.close()` before `maps.delete(id)`.

## Move from Google Maps or Mapbox

`GoogleMapsAdapter` and `MapboxAdapter` answer with the original JSON: the code that reads it does not change. See [the whole method](/docs/migrate).

```kotlin
val google = GoogleMapsAdapter(oam)
val json = google.directions(origin = from, destination = to, language = "en")
```

## What is tested

The API calls, the guidance and the adapters have automatic tests, compared with the SDK for JavaScript. The map has not been tried on a real phone yet.
