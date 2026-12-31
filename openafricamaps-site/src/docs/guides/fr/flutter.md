# OpenAfricaMaps SDK for Flutter

> Toute l’API, la carte, la recherche, le guidage et les cartes sans réseau.

## Où il marche

| | Android | iOS | Web | Ordinateur |
| :--- | :--- | :--- | :--- | :--- |
| Appels à l’API, guidage | Oui | Oui | Oui | Oui |
| Carte `OamMap` | Oui | Oui | Oui | Non |
| Champ de recherche, liste de lieux | Oui | Oui | Oui | Oui |
| Carte sans réseau | Oui | Oui | Non | Recherche seulement |

La carte ne s’affiche pas dans une application Windows, Mac ou Linux : le moteur qu’elle utilise n’existe pas pour ces systèmes. iOS n’a pas encore été essayé sur un vrai appareil.

## Installer

Ajoutez le SDK, puis lancez `flutter pub get` :

```yaml
# pubspec.yaml
dependencies:
  openafricamaps: ^1.0.0-rc.3
```

Sur Android, la carte demande `minSdk = 24` et Java 21. Une application publiée refuse les adresses en `http://` : utilisez `https`, ou `android:usesCleartextTraffic="true"` pour un essai local.

```dart
import 'package:openafricamaps/openafricamaps.dart';

final oam = OamClient(
  baseUrl: 'https://cartes.exemple.org',
  apiKey: 'votre-cle-publique',
);
```

## Appeler l’API

```dart
try {
  final places = await oam.places(category: 'pharmacie', near: const GeoPoint(12.6392, -8.0028));
  print(places.data.first.name);
} on OamApiException catch (error) {
  print('${error.code} ${error.requestId}');
}
```

Voir [les méthodes](/docs/sdks#les-methodes). Chacune a son exemple dans la page de son API. Une demande s’arrête après 15 secondes. Sans réseau, vous recevez les exceptions du paquet `http` : `ClientException` ou `TimeoutException`.

## Afficher la carte

```dart
OamMap(
  client: oam,
  center: const GeoPoint(12.6392, -8.0028),
  theme: OamMapTheme.dark,
  lang: 'fr',
  markers: [
    for (final place in places)
      OamMarker(id: place.id, point: place.location, label: place.name),
  ],
  lines: [OamLine(id: 'trajet', points: route.points)],
  onReady: (controller) => controller.fit(route.points),
  onMarkerTap: (marker) => print(marker.id),
)
```

Pour changer ce qu’elle montre, reconstruisez le widget. Pour la déplacer, utilisez le contrôleur : `moveTo`, `fit`. La carte ne lit pas le GPS : donnez-lui la `position` obtenue par votre application, avec `geolocator` par exemple.

Les crédits doivent rester visibles : un appui dessus ouvre une fenêtre avec les sources et leurs licences. Si vos boutons les cachent, mettez `showCredits: false` et placez `OamCredits` vous-même.

### Mettre une icône sur un repère

```dart
markers: [
  OamMarker(id: 'moto', point: const GeoPoint(12.65, -8.0), label: 'Awa', color: const Color(0xFF0F766E), icon: OamIcon.motorcycle),
  OamMarker(id: 'shop', point: const GeoPoint(12.64, -8.01), icon: OamIcon.image(const AssetImage('assets/logo.png'), size: 48)),
],
```

Les noms sont `motorcycle`, `bicycle`, `car`, `bus`, `truck`, `shop`, `market`, `restaurant`, `hotel`, `home`, `pharmacy`, `hospital`, `school`, `bank`, `fuel`, `garage`, `package`, `person`, `flag`, `star`. L’icône se dessine dans le rond, qui garde la couleur choisie avec `color`.

Écrivez-les `OamIcon.shop`. Votre propre image prend la place du rond. `size` est son plus grand côté, 40 par défaut. Le rond reste affiché pendant le chargement, ou si l’image est illisible.

## Poser un champ de recherche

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
  openLabel: 'Ouvert',
  closedLabel: 'Fermé',
  onTap: (place) => print(place.name),
)
```

Les deux prennent les couleurs de votre thème.

## Guider un conducteur

```dart
final session = NavigationSession(
  oam,
  destination: const GeoPoint(12.65, -7.98),
  options: const NavigationOptions(mode: TransportMode.motorcycle, lang: 'fr'),
);

session.events.listen((event) {
  switch (event) {
    case ProgressEvent(:final state):
      print(state.nextManeuver?.instruction);
    case AnnouncementEvent(:final text?):
      print(text); // à faire dire par flutter_tts
    case ReroutedEvent(:final route):
      print(route.points.length);
    case ArrivalEvent():
      print('Arrivé');
    default:
  }
});

await session.start(const GeoPoint(12.6392, -8.0028));
```

Pour chaque position du GPS, appelez `session.updatePosition(position, heading: cap, speed: vitesse)`, avec le cap en degrés et la vitesse en mètres par seconde. Appelez `dispose()` à la fermeture de l’écran. Les règles sont celles du [SDK for JavaScript](/docs/javascript#guider-un-conducteur) : un test rejoue 46 parcours sur les deux et compare chaque événement.

`RouteDrive` avance le long d’un trajet sans GPS, pour tout essayer à votre bureau.

## Travailler sans réseau

`OfflineMaps` télécharge une ville entière, puis l’affiche et y cherche. Voir [le guide](/docs/hors-ligne#dans-une-application-flutter).

## Sur le web

- Le moteur de la carte vient du site unpkg. Pour le servir vous-même, copiez le dossier `dist` de `maplibre-gl` 6.16.0 dans `web/maplibre/` et appelez `OamMap.webEngineFolder('maplibre')` avant `runApp`.
- Entourez d’un `PointerInterceptor` les boutons posés sur la carte, sinon elle reçoit leurs clics.
- Le service doit accepter votre site : c’est le réglage `CORS_ORIGIN`.
