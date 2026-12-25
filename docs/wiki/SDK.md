# SDK

`@openafricamaps/sdk` est la bibliothèque TypeScript du projet. Elle évite d'écrire soi-même les appels à l'API. Elle n'a aucune dépendance et marche dans un navigateur comme avec Node.js 18 ou plus.

Elle n'est pas encore publiée sur npm : construisez-la avec `pnpm build:sdk`, dans `packages/sdk`. La liste complète des méthodes et des options est dans [le README du SDK](https://github.com/openafricamaps/openafricamaps/blob/main/packages/sdk/README.md).

## Premiers pas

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

| Domaine | Méthodes |
| :--- | :--- |
| Recherche | `geocode`, `geocodeBatch`, `autocomplete`, `reverse`, `reverseBatch`, `search` |
| Lieux | `places`, `place`, `categories`, `placesAlongRoute`, `aggregatePlaces` |
| Géographie | `countries`, `country`, `areas`, `area`, `localities` |
| Trajets | `directions`, `navigation`, `eta`, `matrix`, `mapMatching`, `optimize`, `nearest`, `isochrone` |
| Cartes | `mapStyles`, `mapMetadata`, `styleUrl`, `staticMapUrl`, `pmtilesUrl`, `legalUrl` |
| Hors ligne | `offlinePacks`, `offlinePackDownloadUrl`, `offlinePackSearchUrl` |
| Service | `capabilities`, `health` |

Deux aides pour l'affichage : `createMapLibreOptions(oam, { style: 'light', lang: 'fr' })` prépare une carte MapLibre ; `createAddressAutocomplete` et `renderPlacesList` ajoutent un champ de recherche et une liste de lieux sans React ni Vue.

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

Un simulateur de livreur à Bamako se trouve dans `packages/sdk/examples/navigation-simulator`. La navigation n'a pas encore été essayée sur un vrai téléphone.

## Flutter

`packages/flutter` offre la même chose aux applications Flutter : toute l'API, la navigation GPS et un widget de carte, `OamMap`. Il n'est pas encore sur pub.dev : indiquez son dossier dans `pubspec.yaml`. Les exemples sont dans [son README](https://github.com/openafricamaps/openafricamaps/blob/main/packages/flutter/README.md).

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
- Les cartes hors ligne se listent et leur adresse de téléchargement est donnée, mais leur affichage et leur recherche restent à écrire.

Il n'existe pas de SDK pour React Native.

## Venir de Google Maps ou de Mapbox

| | Google Maps | Mapbox | OpenAfricaMaps |
| :--- | :--- | :--- | :--- |
| Clé | `?key=` | `?access_token=` | `Authorization: Bearer` |
| Ordre des positions | `lat,lng` | `lng,lat` | `lat,lng` |
| Réponse | `status` et résultats | `code` ou GeoJSON | `{ data, meta }` |
| Adresse → position | Geocoding | Search | `/v1/geocode` |
| Position → adresse | Reverse Geocoding | Reverse | `/v1/geocode/reverse` |
| Autocomplétion | Places Autocomplete | Search Box | `/v1/geocode/autocomplete` |
| Trajet | Directions | Directions | `/v1/directions`, `/v1/navigation` |
| Matrice | Distance Matrix | Matrix | `/v1/matrix` |
| Tournée | Waypoint Optimization | Optimization | `/v1/optimize` |
| Trace GPS | Roads | Map Matching | `/v1/map-matching`, `/v1/nearest` |
| Zone atteignable | — | Isochrone | `/v1/isochrone` |
| Carte et images | Maps JS, Static Maps | GL JS, Static Images | `/v1/maps/styles`, `/v1/maps/static` |
| Hors ligne | — | Offline Regions | `/v1/offline/packs` |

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

- **Google** : `geocode`, `reverseGeocode`, `directions`, `distanceMatrix`, `staticMapUrl`.
- **Mapbox** : `forwardGeocode`, `reverseGeocode`, `getDirections`, `getIsochrone`.
