# Migrating from Google Maps API & Mapbox to OpenAfricaMaps

## Coordinate convention
OpenAfricaMaps uses `latitude,longitude` in URL query parameters (`at=12.6392,-8.0028`, `from=...&to=...`), matching Google Maps and avoiding the common lat/lng swap bug. GeoJSON geometries in responses follow RFC 7946 (`[longitude, latitude]`).

## Endpoint & SDK cheat sheet

| Capability | Google Maps / Mapbox | OpenAfricaMaps Endpoint |
|---|---|---|
| Forward geocoding | Geocoding API / Search Box | `GET /v1/geocode?q=...&country=ml&lang=fr` (supports Plus Codes like `7C4HJXQ9+22`) |
| Batch geocoding | Custom loop | `POST /v1/geocode/batch` (up to 100 items) |
| Autocomplete | Places Autocomplete | `GET /v1/geocode/autocomplete?q=...&at=lat,lng` |
| Reverse geocoding | Reverse Geocode | `GET /v1/geocode/reverse?at=lat,lng&detail=address` (admin area + Voronoi locality + landmark + Plus Code) |
| Directions | Directions API | `GET\|POST /v1/directions` & `GET /v1/navigation` (6 modes incl. `motorcycle`, `tricycle`, `walking`, `cycling`, 5 languages, `avoid`, `departure_time`) |
| Distance Matrix | Distance Matrix API | `GET /v1/matrix` |
| Route Optimization (TSP) | Waypoint Optimization / Mapbox Optimization | `GET\|POST /v1/optimize` |
| Snap to Road | Roads API (`nearestRoads` / Map Matching) | `GET /v1/nearest` & `GET\|POST /v1/map-matching` |
| Isochrone | Mapbox Isochrone | `GET /v1/isochrone?center=lat,lng&contours=5,10,15` |
| Places along route | Route-corridor search | `POST /v1/places/along-route` |
| Vector Maps & Styles | Mapbox Vector Tiles / Style JSON | `GET /v1/maps/styles/{id}` & `GET /v1/tiles/basemap/{z}/{x}/{y}.pbf` & `/v1/tiles/basemap.pmtiles` |
| Static Maps | Static Maps API | `GET /v1/maps/static?center=...&markers=...&path=...` |
| Offline Mobile Packs | Mapbox Offline Regions | `GET /v1/offline/packs` & Range download |
| Public Transit (GTFS) | Directions (`transit`) | `GET /v1/transit/{stops,routes,plan}` |

## 1-Line SDK Migration

Install `@openafricamaps/sdk` from `packages/sdk`:

### From `@googlemaps/google-maps-services-js`
```ts
import { OamClient, GoogleMapsAdapter } from '@openafricamaps/sdk';

const oam = new OamClient({ baseUrl: 'https://maps.example.org/v1', apiKey: '...' });
const client = new GoogleMapsAdapter(oam);

const geo = await client.geocode({ address: 'Badalabougou', region: 'ml' });
const route = await client.directions({
  origin: { lat: 12.6392, lng: -8.0028 },
  destination: { lat: 12.65, lng: -7.99 },
  mode: 'motorcycle',
});
```

### From `@mapbox/mapbox-sdk` & Mapbox GL JS
```ts
import { OamClient, MapboxAdapter, createMapLibreOptions } from '@openafricamaps/sdk';
import maplibregl from 'maplibre-gl';

const oam = new OamClient({ baseUrl: 'https://maps.example.org/v1', apiKey: 'pk_...' });
const mapbox = new MapboxAdapter(oam);

const map = new maplibregl.Map({
  container: 'map',
  ...createMapLibreOptions(oam, { style: 'light', lang: 'fr' }),
});
```
