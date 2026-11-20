/**
 * Feature discovery, without a key (`GET /v1/capabilities`).
 *
 * An object of booleans rather than a list: `features.routing` reads well,
 * and a key a client does not know yet is simply `undefined`. A feature that
 * does not exist is listed as `false` so clients can test for it today and
 * pick it up the day it ships.
 *
 * These flags describe the API, not the data: `routing: true` means the
 * endpoints exist; they answer 503 until a routing build has run.
 */
export const PUBLIC_API_FEATURES = {
  places: true,
  search: true,
  geocoding: true,
  batchGeocoding: true,
  reverseGeocoding: true,
  plusCodes: true,
  routing: true,
  navigation: true,
  eta: true,
  matrix: true,
  mapMatching: true,
  routeOptimization: true,
  nearest: true,
  isochrone: true,
  vectorTiles: true,
  staticMaps: true,
  staticMapsRaster: true,
  offlineMaps: true,
  transit: true,
  elevation: true,
  satelliteImagery: true,
  streetView: true,
  geofencing: true,
  tracking: true,
  // No reliable real-time traffic flow probe feed in OpenStreetMap.
  trafficFlow: false,
} as const;
