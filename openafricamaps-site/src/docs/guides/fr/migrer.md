# Venir de Google Maps ou de Mapbox

> Ce qui change, ce qui reste, et ce que nous n’avons pas.

## Le même service, d’un côté et de l’autre

| OpenAfricaMaps | Google Maps Platform | Mapbox |
| :--- | :--- | :--- |
| [Map Tiles](/docs/map-tiles) | Maps JavaScript, Maps SDK, Map Tiles | GL JS, Maps SDK |
| [Static Maps](/docs/static-maps) | Maps Static | Static Images |
| [Offline Maps](/docs/offline-maps) | — | Offline Regions |
| [Directions](/docs/directions) | Routes, Directions | Directions |
| [Navigation](/docs/navigation) | Navigation SDK | Navigation SDK |
| [Distance Matrix](/docs/distance-matrix) | Routes, Distance Matrix | Matrix |
| [Route Optimization](/docs/route-optimization) | Route Optimization | Optimization |
| [Isochrone](/docs/isochrone) | — | Isochrone |
| [Roads](/docs/roads) | Roads | Map Matching |
| [Places](/docs/places) | Places | Search Box |
| [Geocoding](/docs/geocoding) | Geocoding | Geocoding |
| [Address Validation](/docs/address-validation) | Address Validation | — |
| [Boundaries](/docs/boundaries) | Boundaries, dans la carte | Boundaries |
| [Time Zone](/docs/time-zone) | Time Zone | — |

## Ce que nous n’avons pas

- **Le trafic en direct.** Il faut des millions de téléphones qui envoient leur position. Le service sait appliquer des heures de pointe moyennes.
- **Street View**, les photos et les avis des lieux.
- **L’altitude**, la qualité de l’air, le potentiel solaire.
- **Le monde entier.** Vous installez les pays dont vous avez besoin. Le Mali est essayé de bout en bout, et le Sénégal a été essayé à Dakar ; les 52 autres ont été importés, avec la recherche et les adresses essayées dans la capitale.

## Ce que vous y gagnez

- Pas de facture par demande : vous payez votre serveur.
- Les positions de vos clients restent chez vous.
- Des repères dans les adresses et le guidage, là où les rues n’ont pas de nom.
- La moto et le tricycle, qui passent où la voiture ne passe pas.

## Ce qui change dans votre code

| | Google Maps | Mapbox | OpenAfricaMaps |
| :--- | :--- | :--- | :--- |
| Clé | `?key=` | `?access_token=` | `Authorization: Bearer` |
| Position | `lat,lng` | `lng,lat` | `lat,lng` |
| Réponse | `status` et résultats | `code` ou GeoJSON | `{ data, meta }` |
| Erreur | `status` dans la réponse | Code HTTP | Code HTTP et `error.code` |

## Changer sans tout réécrire

Les adaptateurs répondent avec le JSON d’origine : le code qui le lit ne change pas.

```ts
import { GoogleMapsAdapter, MapboxAdapter } from '@openafricamaps/sdk';

const google = new GoogleMapsAdapter(oam);
const trip = await google.directions({
  origin: { lat: 12.6392, lng: -8.0028 },
  destination: { lat: 12.65, lng: -7.98 },
  language: 'fr',
});

const mapbox = new MapboxAdapter(oam);
const found = await mapbox.forwardGeocode({ query: 'Badalabougou', proximity: [-8.0028, 12.6392] });
```

```dart
final google = GoogleMapsAdapter(oam);
final trip = await google.directions(
  origin: const GeoPoint(12.6392, -8.0028),
  destination: const GeoPoint(12.65, -7.98),
  language: 'fr',
);
```

| Adaptateur | Méthodes |
| :--- | :--- |
| `GoogleMapsAdapter` | `geocode`, `reverseGeocode`, `placeAutocomplete`, `nearbySearch`, `placeDetails`, `validateAddress`, `directions`, `distanceMatrix`, `timezone`, `staticMapUrl` |
| `MapboxAdapter` | `forwardGeocode`, `reverseGeocode`, `getDirections`, `getMatrix`, `getOptimization`, `getIsochrone` |

Ils remplissent les champs courants, pas tous ceux d’origine. Un trajet de voiture donné à la place d’un trajet de moto est signalé dans `warnings`, côté Google.

## Une méthode sûre

1. Listez les demandes que votre application envoie vraiment.
2. Remplacez-les par l’adaptateur, et comparez les réponses sur vos propres adresses.
3. Passez aux méthodes du SDK une par une : elles donnent plus, comme le repère et la phrase d’adresse.
