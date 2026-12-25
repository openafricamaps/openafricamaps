import { isFeatureOn } from '../../settings/features';

/**
 * Feature discovery, without a key (`GET /v1/capabilities`).
 *
 * An object of booleans rather than a list: `features.routing` reads well,
 * and a key a client does not know yet is simply `undefined`. A feature that
 * does not exist is listed as `false` so clients can test for it today and
 * pick it up the day it ships.
 *
 * These flags describe the API, not the data: `routing: true` means the
 * endpoints exist; they answer 503 until a routing build has run. A feature
 * switched off in the administration is announced as `false`.
 */
export const PUBLIC_API_FEATURES = {
  places: true,
  search: true,
  geocoding: true,
  batchGeocoding: true,
  reverseGeocoding: true,
  plusCodes: true,
  addressValidation: true,
  routing: true,
  navigation: true,
  eta: true,
  matrix: true,
  mapMatching: true,
  routeOptimization: true,
  nearest: true,
  isochrone: true,
  adminAreas: true,
  geofencing: true,
  timeZone: true,
  vectorTiles: true,
  staticMaps: true,
  staticMapsRaster: true,
  offlineMaps: true,
  // No reliable real-time traffic flow probe feed in OpenStreetMap.
  trafficFlow: false,
} as const;

/** The same list, once the choices of the operator are applied. */
export function currentFeatures() {
  return Object.fromEntries(
    Object.entries(PUBLIC_API_FEATURES).map(([feature, exists]) => [
      feature,
      exists && isFeatureOn(feature),
    ]),
  );
}
