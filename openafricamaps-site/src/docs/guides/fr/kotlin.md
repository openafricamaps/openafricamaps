# OpenAfricaMaps SDK for Kotlin

> Toute l’API pour Android et les serveurs Java, avec une carte, un champ de recherche et des cartes hors ligne pour Jetpack Compose.

## Deux bibliothèques

| | Pour | Ce qu’elle contient |
| :--- | :--- | :--- |
| `openafricamaps` | Android, ou un serveur avec Java 11 | Toute l’API, le guidage, les adaptateurs Google Maps et Mapbox |
| `openafricamaps-android` | Android 6 ou plus, avec Jetpack Compose | La première, plus la carte, le champ de recherche, la liste de lieux et les cartes hors ligne |

## Installer

Les bibliothèques ne sont pas encore sur Maven Central. Construisez-les une fois, avec Java 21 et le SDK Android (`ANDROID_HOME`) :

```bash
git clone --branch v1.0.0-rc.2 https://github.com/openafricamaps/openafricamaps.git
cd openafricamaps/OpenAfricaMaps/sdks/kotlin && ./gradlew publishToMavenLocal
```

Puis, dans votre projet :

```kotlin
// settings.gradle.kts
dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
        mavenLocal()
    }
}

// build.gradle.kts
dependencies {
    implementation("io.github.openafricamaps:openafricamaps-android:1.0.0-rc.2")
}
```

Sur un serveur, utilisez plutôt `io.github.openafricamaps:openafricamaps:1.0.0-rc.2`. Une application Android demande Kotlin 2.3 et `compileSdk` 35, ou plus. Android refuse les adresses en `http://` : utilisez `https`, ou `android:usesCleartextTraffic="true"` pour un essai local.

## Appeler l’API

```kotlin
val oam = OamClient("https://cartes.exemple.org", apiKey = "votre-cle-publique")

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
    println("Pas de réseau, ou réponse trop lente")
}
```

Les méthodes sont des fonctions `suspend`, sauf celles qui finissent par `Url`, qui ne font que construire une adresse. Annuler la coroutine arrête la demande. Voir [les méthodes](/docs/sdks#les-methodes).

## Afficher la carte

```kotlin
var map by remember { mutableStateOf<OamMapController?>(null) }

OamMap(
    client = oam,
    center = GeoPoint(12.6392, -8.0028),
    modifier = Modifier.fillMaxSize(),
    theme = if (isSystemInDarkTheme()) OamMapTheme.DARK else OamMapTheme.LIGHT,
    lang = "fr",
    markers = places.map { OamMarker(it.id, it.location, it.name) },
    lines = listOf(OamLine("trajet", route.points)),
    onReady = {
        map = it
        it.fit(route.points)
    },
    onMarkerTap = { println(it.id) },
)
```

Pour changer ce qu’elle montre, recomposez. Pour la déplacer, utilisez le contrôleur. `controller.maplibre` donne accès à tout le reste de MapLibre Native.

Les crédits doivent rester visibles : si vos boutons les cachent, mettez `showCredits = false` et placez `OamCredits` vous-même. La carte ne lit pas le GPS : donnez-lui la `position` obtenue par votre application. MapLibre ajoute quand même les deux permissions de localisation ; si elles ne vous servent pas, retirez-les du manifeste :

```xml
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" tools:node="remove" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" tools:node="remove" />
```

## Poser un champ de recherche

```kotlin
OamSearchField(
    client = oam,
    near = position,
    country = "ml",
    placeholder = { Text("Où allez-vous ?") },
    onSelected = { map?.moveTo(it.point) },
)

OamPlacesList(places, openLabel = "Ouvert", closedLabel = "Fermé", onClick = { println(it.name) })
```

Les deux suivent le `MaterialTheme` de votre application.

## Guider un conducteur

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
            is NavigationEvent.Progress -> println(event.state.nextManeuver?.instruction)
            is NavigationEvent.Announcement -> event.text?.let(::speak) // à faire dire par le téléphone
            is NavigationEvent.Rerouted -> println(event.route.points.size)
            is NavigationEvent.Arrival -> println("OK")
            else -> Unit
        }
    }
}

session.start(GeoPoint(12.6392, -8.0028))
// Pour chaque position du GPS : cap en degrés, vitesse en mètres par seconde.
session.updatePosition(position, heading = heading, speed = speed)
```

Appelez `stop()` pour abandonner le trajet. Les règles sont celles du [SDK for JavaScript](/docs/javascript#guider-un-conducteur). `RouteDrive` avance le long d’un trajet sans GPS, pour tout essayer à votre bureau.

## Travailler sans réseau

Une zone contient la carte et la recherche ; un nouveau trajet demande toujours le réseau. Celui qui gère le service [prépare les zones](/docs/hors-ligne#preparer-une-zone).

```kotlin
val maps = OfflineMaps(oam, context.noBackupFilesDir)

// Une fois, avec du réseau.
val pack = oam.offlinePacks().data.first()
maps.download(pack, lang = "fr") { done -> println(done) }

// Ensuite, sans réseau.
val area = maps.installed().first()
val style = area.style()
val streets = area.search("hopital gab", near = position)
val pharmacies = area.nearby(position, category = "pharmacie")

// Dans l’interface :
OamMap(client = oam, center = area.pack.bbox.center, style = style)
OamSearchField(client = oam, onSelected = { println(it.point) }, fallback = area::suggest)
```

- Un téléchargement coupé reprend où il s’était arrêté quand vous rappelez `download()`. Annulez la coroutine pour l’arrêter.
- `area.isOlderThan(pack)` dit s’il faut télécharger à nouveau.
- Appelez `area.close()` avant `maps.delete(id)`.

## Venir de Google Maps ou Mapbox

`GoogleMapsAdapter` et `MapboxAdapter` répondent avec le JSON d’origine : le code qui le lit ne change pas. Voir [toute la méthode](/docs/migrer).

```kotlin
val google = GoogleMapsAdapter(oam)
val json = google.directions(origin = from, destination = to, language = "fr")
```

## Ce qui est testé

Les appels à l’API, le guidage et les adaptateurs ont des tests automatiques, comparés au SDK for JavaScript. La carte n’a pas encore été essayée sur un vrai téléphone.
