# OpenAfricaMaps SDK for Swift

> Toute l’API, le guidage et les cartes hors ligne, avec une carte et un champ de recherche pour SwiftUI.

## Trois bibliothèques

| | Ce qu’elle contient | iOS | macOS | Linux |
| :--- | :--- | :--- | :--- | :--- |
| `OpenAfricaMaps` | L’API, le guidage, les adaptateurs Google Maps et Mapbox | Oui | Oui | Oui |
| `OpenAfricaMapsOffline` | Télécharger des zones, chercher dedans | Oui | Oui | Oui |
| `OpenAfricaMapsUI` | `OamMap`, `OamSearchField`, `OamPlacesList`, `OamCredits` | Oui | Non | Non |

Il faut Swift 6.2, donc Xcode 26, et iOS 15.5 ou macOS 12.

## Installer

Dans Xcode, choisissez **Add Package Dependencies**, collez `https://github.com/openafricamaps/openafricamaps-swift` et choisissez **Exact Version**, `1.0.0-rc.3`. Dans un paquet :

```swift
// Package.swift: dans les dépendances du paquet, puis de la cible
.package(url: "https://github.com/openafricamaps/openafricamaps-swift", from: "1.0.0-rc.3"),
.product(name: "OpenAfricaMaps", package: "openafricamaps-swift"),
```

La version actuelle est une version d’essai : avec `from: "1.0.0"`, Swift ne la trouve pas.

iOS refuse les adresses en `http://` : utilisez `https`, ou `NSAllowsLocalNetworking` pour un essai local.

## Appeler l’API

```swift
import OpenAfricaMaps

let oam = OamClient(baseUrl: URL(string: "https://cartes.exemple.org")!, apiKey: "votre-cle-publique")
let home = LatLng(12.6392, -8.0028)

do {
  let places = try await oam.places(category: "pharmacie", near: home)
  let trip = try await oam.directions(from: home, to: places.data[0].location, mode: .motorcycle)
  print(trip.data.routes[0].durationSeconds)
} catch let error as OamApiError {
  print(error.code, error.requestId ?? "")
}
```

Sans réseau, l’erreur est une `URLError`. Annuler la tâche annule la demande. Voir [les méthodes](/docs/sdks#les-methodes).

## Afficher la carte

```swift
import OpenAfricaMapsUI

OamMap(
  client: oam,
  center: home,
  theme: .dark,
  lang: "fr",
  markers: places.map { OamMarker(id: $0.id, position: $0.location, label: $0.name) },
  lines: [OamLine(id: "trajet", points: route.geometry.points)],
  onReady: { controller in controller.fit(route.geometry.points) },
  onMarkerTap: { marker in print(marker.id) }
)
```

Pour changer ce qu’elle montre, changez les valeurs. Pour la déplacer, utilisez le contrôleur. `controller.maplibre` est la `MLNMapView`, pour tout le reste.

La carte ne lit pas le GPS : donnez-lui la `position` obtenue par votre application. Les crédits doivent rester visibles : si vos vues les cachent, mettez `showCredits: false` et placez `OamCredits` vous-même.

### Mettre une icône sur un repère

```swift
markers: [
  OamMarker(id: "moto", position: LatLng(12.65, -8.0), label: "Awa", color: "#0F766E", icon: .motorcycle),
  OamMarker(id: "shop", position: LatLng(12.64, -8.01), icon: .image(named: "logo", size: 48)),
]
```

Les noms sont `motorcycle`, `bicycle`, `car`, `bus`, `truck`, `shop`, `market`, `restaurant`, `hotel`, `home`, `pharmacy`, `hospital`, `school`, `bank`, `fuel`, `garage`, `package`, `person`, `flag`, `star`. L’icône se dessine dans le rond, qui garde la couleur choisie avec `color`.

Écrivez-les `.shop`. Votre propre image prend la place du rond. `size` est son plus grand côté, 40 par défaut.

## Poser un champ de recherche

```swift
OamSearchField("Où allez-vous ?", client: oam, near: position, country: "ml") { choice in
  controller.moveTo(choice.position)
}

OamPlacesList(places: places, openLabel: "Ouvert", closedLabel: "Fermé") { place in print(place.name) }
```

Pour un champ à vous, `OamSuggester` contient la même logique, sans aucune vue.

## Guider un conducteur

```swift
let session = try NavigationSession(
  client: oam, destination: LatLng(12.65, -7.98),
  options: NavigationOptions(mode: .motorcycle, lang: "fr"))

let guide = Task {
  for await event in session.events {
    switch event {
    case .progress(let state): print(state.nextManeuver?.instruction ?? "")
    case .announcement(let call): if let text = call.text { speak(text) } // à faire dire par le téléphone
    case .rerouted(let route, _): print(route.geometry.points.count)
    case .arrival: print("OK")
    default: break
    }
  }
}

try await session.start(home)
// Pour chaque position du GPS : cap en degrés, vitesse en mètres par seconde.
session.updatePosition(position, heading: heading, speed: speed)
```

`updatePosition()` s’appelle depuis n’importe quel fil. Appelez `stop()` à la fermeture de l’écran. Les règles sont celles du [SDK for JavaScript](/docs/javascript#guider-un-conducteur). `RouteDrive` avance le long d’un trajet sans GPS, pour tout essayer à votre bureau.

## Travailler sans réseau

Une zone contient la carte et la recherche ; un nouveau trajet demande toujours le réseau. Celui qui gère le service [prépare les zones](/docs/hors-ligne#preparer-une-zone).

```swift
import OpenAfricaMapsOffline

let folder = try FileManager.default.url(
  for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
let maps = OfflineMaps(client: oam, directory: folder)

// Une fois, avec du réseau.
if let pack = try await oam.offlinePacks().data.first {
  _ = try await maps.download(pack, lang: "fr") { done in print(done) }
}

// Ensuite, sans réseau.
let area = maps.installed()[0]
let streets = try area.search("hopital gab", near: position)
let pharmacies = try area.nearby(position, category: "pharmacie")

// Dans l’interface :
OamMap(client: oam, center: area.pack.bbox.center, style: try? area.style())
OamSearchField(client: oam, fallback: area.suggest) { choice in print(choice.position) }
```

- Un téléchargement coupé reprend où il s’était arrêté quand vous rappelez `download()`. Il avance quand l’application est ouverte, pas en arrière-plan.
- `area.isOlder(than: pack)` dit s’il faut télécharger à nouveau.
- Appelez `area.close()` avant `maps.delete(id)`.

## Venir de Google Maps ou Mapbox

`GoogleMapsAdapter` et `MapboxAdapter` répondent avec le JSON d’origine. Voir [toute la méthode](/docs/migrer).

```swift
let google = GoogleMapsAdapter(client: oam)
let json = try await google.directions(origin: home, destination: work, language: "fr")
let line = json["routes"][0]["overview_polyline"]["points"].string
```

## Ce qui est testé

L’API, le guidage et la recherche hors ligne sont testés sous Linux et macOS. La carte est compilée pour iOS, mais n’a pas encore été affichée sur un appareil.
