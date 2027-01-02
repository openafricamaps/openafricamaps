# Move from Google Maps or Mapbox

> What changes, what stays, and what we do not have.

## The same service, on each side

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
| [Boundaries](/docs/boundaries) | Boundaries, in the map | Boundaries |
| [Time Zone](/docs/time-zone) | Time Zone | — |

## What we do not have

- **Live traffic.** It takes millions of phones sending their position. The service can apply average rush hours.
- **Street View**, photos and reviews of places.
- **Elevation**, air quality, solar potential.
- **The whole world.** You install the countries you need. Mali is tested from end to end, and Senegal was tried in Dakar; the 52 others were imported, and their search and addresses tried in the capital.

## What you gain

- No bill per request: you pay for your server.
- The positions of your customers stay with you.
- Landmarks in the addresses and the guidance, where streets have no name.
- Motorcycles and tricycles, which go where cars cannot.

## What changes in your code

| | Google Maps | Mapbox | OpenAfricaMaps |
| :--- | :--- | :--- | :--- |
| Key | `?key=` | `?access_token=` | `Authorization: Bearer` |
| Position | `lat,lng` | `lng,lat` | `lat,lng` |
| Answer | `status` and results | `code` or GeoJSON | `{ data, meta }` |
| Error | `status` in the answer | HTTP code | HTTP code and `error.code` |

## Switch without rewriting everything

The adapters answer with the original JSON: the code that reads it does not change.

```ts
import { GoogleMapsAdapter, MapboxAdapter } from '@openafricamaps/sdk';

const google = new GoogleMapsAdapter(oam);
const trip = await google.directions({
  origin: { lat: 12.6392, lng: -8.0028 },
  destination: { lat: 12.65, lng: -7.98 },
  language: 'en',
});

const mapbox = new MapboxAdapter(oam);
const found = await mapbox.forwardGeocode({ query: 'Badalabougou', proximity: [-8.0028, 12.6392] });
```

```dart
final google = GoogleMapsAdapter(oam);
final trip = await google.directions(
  origin: const GeoPoint(12.6392, -8.0028),
  destination: const GeoPoint(12.65, -7.98),
  language: 'en',
);
```

| Adapter | Methods |
| :--- | :--- |
| `GoogleMapsAdapter` | `geocode`, `reverseGeocode`, `placeAutocomplete`, `nearbySearch`, `placeDetails`, `validateAddress`, `directions`, `distanceMatrix`, `timezone`, `staticMapUrl` |
| `MapboxAdapter` | `forwardGeocode`, `reverseGeocode`, `getDirections`, `getMatrix`, `getOptimization`, `getIsochrone` |

They fill the common fields, not all the original ones. A car route given in place of a motorcycle route is reported in `warnings`, on the Google side.

## A safe method

1. List the requests your app really sends.
2. Replace them with the adapter, and compare the answers on your own addresses.
3. Move to the SDK methods one by one: they give more, such as the landmark and the address sentence.
