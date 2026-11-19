# @openafricamaps/sdk

Zero-dependency TypeScript/JavaScript SDK for [OpenAfricaMaps](https://github.com/openafricamaps/openafricamaps).

## Quick start

```ts
import { OamClient, createMapLibreOptions } from '@openafricamaps/sdk';

const oam = new OamClient({
  baseUrl: 'https://maps.example.org/v1',
  apiKey: process.env.OAM_API_KEY,
});

const geo = await oam.geocode({ q: 'Badalabougou', country: 'ml' });
const route = await oam.directions({
  from: [12.6392, -8.0028],
  to: [12.65, -7.98],
  mode: 'motorcycle',
});

// With MapLibre GL JS
const map = new maplibregl.Map({
  container: 'map',
  ...createMapLibreOptions(oam, { style: 'light', lang: 'fr' }),
});
```

## Drop-in migration adapters

- `GoogleMapsAdapter`: compatible with `geocode`, `reverseGeocode`, `directions`, `distanceMatrix`, `staticMapUrl`.
- `MapboxAdapter`: compatible with `forwardGeocode`, `reverseGeocode`, `getDirections`, `getIsochrone`.
