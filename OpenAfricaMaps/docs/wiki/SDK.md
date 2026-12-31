# SDK

Six bibliothèques évitent d'écrire soi-même les appels à l'API. Elles ont les mêmes méthodes, sous les mêmes noms.

| | Pour | Dossier |
| :--- | :--- | :--- |
| **OpenAfricaMaps SDK for JavaScript** | Navigateur (avec la carte) et Node.js 18 ou plus, sans aucune dépendance | [`sdks/sdk`](https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/sdks/sdk/README.md) |
| **OpenAfricaMaps SDK for React Native** | Android et iOS | [`sdks/react-native`](https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/sdks/react-native/README.md) |
| **OpenAfricaMaps SDK for Flutter** | Android, iOS, web et ordinateur | [`sdks/flutter`](https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/sdks/flutter/README.md) |
| **OpenAfricaMaps SDK for Kotlin** | Android 6 ou plus, et serveur Java | [`sdks/kotlin`](https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/sdks/kotlin/README.md) |
| **OpenAfricaMaps SDK for Swift** | iOS 15.5 ou plus, macOS, et serveur Linux | [`sdks/swift`](https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/sdks/swift/README.md) |
| **OpenAfricaMaps SDK for Laravel** | Laravel 12 et 13, avec PHP 8.2 ou plus | [`sdks/laravel`](https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/sdks/laravel/README.md) |

| | Installer |
| :--- | :--- |
| JavaScript | `npm install @openafricamaps/sdk` |
| React Native | `npm install @openafricamaps/react-native @maplibre/maplibre-react-native` |
| Flutter | `openafricamaps: ^1.0.0-rc.3` dans les `dependencies` de `pubspec.yaml`, puis `flutter pub get` |
| Kotlin | `implementation("io.github.openafricamaps:openafricamaps-android:1.0.0-rc.3")` dans `build.gradle.kts` (sur un serveur : `openafricamaps` au lieu de `openafricamaps-android`) |
| Laravel | `composer require "openafricamaps/laravel:^1.0@rc"` (sans `:^1.0@rc`, Composer refuse une version d'essai) |
| Swift | `.package(url: "https://github.com/openafricamaps/openafricamaps-swift", from: "1.0.0-rc.3")` dans `Package.swift`, ou l'adresse du dépôt dans Xcode, avec *Exact Version* `1.0.0-rc.3` |

## Afficher une carte

```ts
import { OamClient } from '@openafricamaps/sdk';
import { OamMap } from '@openafricamaps/sdk/map';

const oam = new OamClient({ baseUrl: 'https://cartes.exemple.org/v1', apiKey: 'cle-publique' });

// <div id="map" style="height: 400px"></div>
const map = new OamMap('#map', {
  client: oam,
  center: [12.6392, -8.0028],   // latitude d'abord
  zoom: 13,
  theme: 'light',
  lang: 'fr',
});
map.setMarkers([{ id: 'a', point: [12.65, -8.0], label: 'Boutique' }]);
map.on('markerclick', (marqueur) => ouvrir(marqueur.id));
```

Rien d'autre à installer : ni feuille de style, ni moteur de carte. `OamMap` existe aussi en React Native, Flutter, Kotlin et Swift, avec les mêmes noms et les mêmes valeurs par défaut.

| Pour | Méthodes et événements |
| :--- | :--- |
| Dessiner | `setMarkers`, `setLines`, `setZones`, `setPosition` : chaque appel remplace le contenu précédent |
| Déplacer la vue | `moveTo`, `fit`, `zoomBy`, `visibleBounds` |
| Changer l'apparence | `setTheme`, `setLang` : les dessins restent affichés |
| Réagir, avec `map.on(…)` | `ready`, `click`, `longpress`, `markerclick`, `usermove`, `error` |
| Fermer | `destroy()` |

- Le conteneur doit avoir une hauteur.
- Une paire s'écrit toujours `[latitude, longitude]`, alors que la `geometry` d'une réponse est du GeoJSON, longitude d'abord. Donnez-la entière : `points: route.geometry`, jamais `route.geometry.coordinates`. TypeScript refuse la seconde forme, et la carte la signale dans la console.
- La clé se lit dans la page : utilisez une clé publique. Elle ne part que vers votre serveur OpenAfricaMaps.
- Les crédits sont toujours affichés, car la licence des données l'exige. Sur un site web : l'icône OpenAfricaMaps et « © OpenStreetMap ». Sur un téléphone : l'icône et un « i ». Un appui ouvre une fenêtre qui nomme OpenStreetMap et les autres sources, avec leurs licences, en français ou en anglais, même sans réseau. Sur un téléphone, le guide de la fondation OpenStreetMap préfère que son nom se voie sans appui : pour le suivre à la lettre, affichez aussi « © OpenStreetMap » dans votre application, par exemple sur son premier écran.
- Avec Next.js, l'import marche côté serveur ; créez la carte dans `useEffect` et appelez `destroy()` en sortant.
- Le clavier déplace la carte et zoome, mais n'atteint pas les marqueurs : si besoin, donnez aussi les lieux dans une liste.

**Icônes des marqueurs.** `icon` pose une icône dans le rond, ou votre propre image à sa place. Les six SDK acceptent les mêmes noms.

```ts
map.setMarkers([
  { id: 'moto', point: [12.65, -8.0], label: 'Awa', color: '#0f766e', icon: 'motorcycle' },
  { id: 'boutique', point: [12.64, -8.01], icon: { url: '/logo.png', size: 48 } },
]);
```

- Noms : `motorcycle`, `bicycle`, `car`, `bus`, `truck`, `shop`, `market`, `restaurant`, `hotel`, `home`, `pharmacy`, `hospital`, `school`, `bank`, `fuel`, `garage`, `package`, `person`, `flag`, `star`.
- Votre image prend la place du rond ; `size` est son plus grand côté, 40 par défaut. Le rond reste affiché pendant le chargement, ou si l'image est illisible.
- Une image d'un autre site doit autoriser le vôtre (CORS).

**Usage avancé.** Le moteur est MapLibre, inclus dans le paquet. `map.maplibre` y donne accès pour les besoins rares. Pour piloter votre propre MapLibre, `createMapLibreOptions(oam, { style: 'light', lang: 'fr' })` prépare ses options et `createOamAttributionControl(oam)` affiche les sources. Toutes les options sont dans le [README du SDK](https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/sdks/sdk/README.md#map).

## Appeler l'API

```ts
import { OamClient, OamApiError } from '@openafricamaps/sdk';

const oam = new OamClient({ baseUrl: 'https://cartes.exemple.org/v1', apiKey: '…' });

try {
  const { data } = await oam.geocode({ q: 'Badalabougou', country: 'ml' });
  const trajet = await oam.directions({
    from: [12.6392, -8.0028],
    to: [12.65, -7.98],
    mode: 'motorcycle',
  });
  if (trajet.meta.modeFallback) prevenirLeConducteur();
} catch (erreur) {
  if (erreur instanceof OamApiError) console.log(erreur.code, erreur.requestId);
}
```

Une position s'écrit `[latitude, longitude]`, `{ latitude, longitude }` ou `"latitude,longitude"`. Une requête s'arrête après 15 secondes. Les réponses `429` et `503` sont réessayées deux fois. Pour lire la page suivante d'une liste de lieux, renvoyez `meta.nextCursor` dans `cursor`.

| Famille | Méthodes |
| :--- | :--- |
| Maps | `mapStyles`, `mapMetadata`, `styleUrl`, `staticMapUrl`, `pmtilesUrl`, `offlinePacks`, `offlinePackDownloadUrl`, `offlinePackSearchUrl` |
| Routes | `directions`, `eta`, `navigation`, `matrix`, `optimize`, `optimizeFleet`, `isochrone`, `mapMatching`, `nearest` |
| Places | `places`, `place`, `categories`, `search`, `autocomplete`, `placesAlongRoute`, `aggregatePlaces`, `geocode`, `geocodeBatch`, `reverse`, `reverseBatch`, `encodePlusCode`, `decodePlusCode`, `validateAddress` |
| Regions | `countries`, `country`, `areas`, `area`, `localities`, `locality`, `geofence`, `timeZone` |
| Service | `capabilities`, `health`, `legalUrl` |

`createAddressAutocomplete` et `renderPlacesList` ajoutent un champ de recherche et une liste de lieux sans React ni Vue.

## La navigation GPS

`NavigationSession` suit le véhicule sur son trajet. Votre application donne chaque point GPS, la session répond par des événements.

```ts
import { NavigationSession } from '@openafricamaps/sdk';

const session = new NavigationSession(oam, { destination: [12.65, -7.98], mode: 'motorcycle' });

session.on('progress', (etat) => afficher(etat));
session.on('announcement', ({ stage, distanceMeters, text }) => {
  if (text) parler(stage === 'now' ? text : `Dans ${distanceMeters} mètres, ${text}`);
});
session.on('rerouted', ({ route }) => tracer(route.geometry));

await session.start([12.6392, -8.0028]);
session.updatePosition(latitude, longitude, cap, vitesse);   // cap en degrés, vitesse en m/s
```

| Fonction | Règle par défaut |
| :--- | :--- |
| Annonces | À 200 m, à 50 m et au moment de tourner |
| Sortie du trajet | Plus de 45 m pendant 5 s |
| Nouveau trajet | Demandé tout seul, avec 10 s au moins entre deux essais |
| Heure d'arrivée | Ajustée selon la vitesse réelle |
| Arrivée | À 25 m |

- **Sans réseau**, l'ancien trajet est gardé et la demande repart plus tard.
- **Un point GPS absurde** est signalé et ignoré.
- **Arrêts intermédiaires** : `waypoints`, et `skipWaypoint()` pour en sauter un.
- Prononcez `announcement.text`, jamais `instruction` : sa distance se compte depuis la manœuvre précédente.

Un simulateur de livreur à Bamako se trouve dans `sdks/sdk/examples/navigation-simulator`. La navigation n'a pas encore été essayée sur un vrai téléphone.

## Flutter

`sdks/flutter` couvre toute l'API, avec la carte (`OamMap`), un champ de recherche (`OamSearchField`), une liste de lieux (`OamPlacesList`), la navigation GPS et les cartes sans réseau. Indiquez son dossier dans `pubspec.yaml`.

```dart
final oam = OamClient(baseUrl: 'https://cartes.exemple.org', apiKey: '…');
final lieux = await oam.places(category: 'pharmacie', near: const GeoPoint(12.6392, -8.0028));

OamMap(
  client: oam,
  center: const GeoPoint(12.6392, -8.0028),
  markers: [for (final lieu in lieux.data) OamMarker(id: lieu.id, point: lieu.location)],
)
```

- La carte s'affiche sur Android, iOS et le web, pas dans une application de bureau.
- La navigation suit les mêmes règles que le SDK TypeScript : un test rejoue les mêmes parcours sur les deux et compare chaque événement.
- L'application lit elle-même le GPS et fait parler le téléphone, par exemple avec `geolocator` et `flutter_tts`.
- **Sans réseau**, sur Android et iOS : `package:openafricamaps/offline.dart` télécharge un pack, reprend un téléchargement coupé, vérifie l'empreinte, affiche la carte et cherche dedans. Le téléchargement et la recherche sont testés avec le vrai pack de Bamako ; l'affichage n'a pas encore été essayé sur un vrai téléphone.

## React Native

`sdks/react-native` s'appuie sur le SDK JavaScript et le réexporte. Il ajoute la carte (`OamMap`), un champ de recherche, une liste de lieux, la navigation (`useNavigation`) et les cartes sans réseau (`@openafricamaps/react-native/offline`).

- Il faut React Native 0.80 ou plus, 0.84 pour le hors ligne. Avec Expo, un « development build » est nécessaire : Expo Go ne suffit pas.
- La carte et un trajet ont été vus sur un téléphone Android, dans OAM-Ride (Expo). Le guidage sur la route et le hors ligne n'y ont pas été essayés, et rien n'a tourné sur un iPhone.

## Kotlin

`sdks/kotlin` contient deux bibliothèques : `openafricamaps` (toute l'API, la navigation et les adaptateurs, sur Android comme sur un serveur) et `openafricamaps-android` (carte, champ de recherche, liste de lieux et cartes sans réseau pour Jetpack Compose).

- La navigation est comparée au SDK TypeScript sur les mêmes parcours que Flutter.
- La carte n'a pas encore été essayée sur un appareil.

## Swift

`sdks/swift` contient trois bibliothèques : `OpenAfricaMaps` (toute l'API, la navigation et les adaptateurs, sans dépendance), `OpenAfricaMapsOffline` (téléchargement des packs et recherche sans réseau) et `OpenAfricaMapsUI` (carte, champ de recherche, liste de lieux et crédits pour SwiftUI).

- Il faut iOS 15.5 et Swift 6.2 (Xcode 26) ou plus récents.
- Les deux premières sont testées sous Linux et macOS, avec les mêmes parcours que Flutter. `OpenAfricaMapsUI` est compilée pour iOS à chaque changement, mais n'a pas encore été essayée sur un iPhone.

## Laravel

`sdks/laravel` apporte toute l'API à une application Laravel, avec des réponses typées. Le composant `<x-oam-map>` affiche l'`OamMap` du SDK JavaScript, avec des repères, des lignes, des zones, une position et les crédits obligatoires. `Oam::fake()` remplace l'API dans vos tests.

- La clé du serveur et la clé publique sont deux réglages séparés : seule la clé publique arrive dans la page.
- Dans Docker ou sur un réseau privé, votre serveur et vos visiteurs n'utilisent pas la même adresse : `OAM_URL` pour les appels de PHP, `OAM_PUBLIC_URL` pour la page. Sans la seconde, la première sert aux deux.
- Votre application sert elle-même le script de la carte : ni CDN, ni paquet npm à installer.
- En JavaScript, `element.oamMap` donne la carte, et l'événement `oam-map:created` dit quand elle est prête à recevoir vos réglages.
- La navigation GPS n'y est pas : elle se fait sur le téléphone.

## Venir de Google Maps ou de Mapbox

| | Google Maps | Mapbox | OpenAfricaMaps |
| :--- | :--- | :--- | :--- |
| Clé | `?key=` | `?access_token=` | `Authorization: Bearer` |
| Ordre des positions | `lat,lng` | `lng,lat` | `lat,lng` |
| Réponse | `status` et résultats | `code` ou GeoJSON | `{ data, meta }` |
| Adresse → position | Geocoding | Search | `/v1/places/geocode` |
| Position → adresse | Reverse Geocoding | Reverse | `/v1/places/geocode/reverse` |
| Autocomplétion | Places Autocomplete | Search Box | `/v1/places/autocomplete` |
| Trajet | Directions | Directions | `/v1/routes/directions`, `/v1/routes/navigation` |
| Matrice | Distance Matrix | Matrix | `/v1/routes/matrix` |
| Tournée d'un livreur | Waypoint Optimization | Optimization | `/v1/routes/optimize` |
| Tournées d'une équipe | Route Optimization | Optimization | `/v1/routes/optimize/fleet` |
| Vérifier une adresse | Address Validation | — | `/v1/places/address-validation` |
| Limites administratives | Boundaries | Boundaries | `/v1/regions/areas`, `/v1/regions/localities` |
| Heure locale | Time Zone | — | `/v1/regions/timezone` |
| Trace GPS | Roads | Map Matching | `/v1/routes/map-matching`, `/v1/routes/nearest` |
| Zone atteignable | — | Isochrone | `/v1/routes/isochrone` |
| Carte et images | Maps JS, Static Maps | GL JS, Static Images | `/v1/maps/styles`, `/v1/maps/static` |
| Hors ligne | — | Offline Regions | `/v1/maps/offline/packs` |

Pour changer sans tout réécrire, deux adaptateurs gardent la forme des appels et des réponses d'origine :

```ts
import { OamClient, GoogleMapsAdapter, MapboxAdapter } from '@openafricamaps/sdk';

const google = new GoogleMapsAdapter(oam);
await google.directions({
  origin: { lat: 12.6392, lng: -8.0028 },
  destination: { lat: 12.65, lng: -7.99 },
  mode: 'motorcycle',
});

const mapbox = new MapboxAdapter(oam);
await mapbox.forwardGeocode({ query: 'Badalabougou', proximity: [-8.0028, 12.6392] });
```

- **Google** : `geocode`, `reverseGeocode`, `placeAutocomplete`, `nearbySearch`, `placeDetails`, `validateAddress`, `directions`, `distanceMatrix`, `timezone`, `staticMapUrl`.
- **Mapbox** : `forwardGeocode`, `reverseGeocode`, `getDirections`, `getMatrix`, `getOptimization`, `getIsochrone`.

Les six SDK contiennent ces adaptateurs.

**Ce que Google a et que ce projet n'a pas** : le trafic en direct, Street View, les photos et les avis des lieux, l'altitude, et le monde entier d'un seul coup.
