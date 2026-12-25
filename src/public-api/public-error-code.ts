/**
 * Error codes of the public API.
 *
 * A message can be reworded or translated; a code cannot. Clients branch on
 * the code:
 *
 *     if (err.code === "RATE_LIMIT_EXCEEDED") retryLater();
 *
 * These codes are part of the public contract: their meaning never changes.
 */
export const PublicErrorCode = {
  // 400
  INVALID_PARAMETER: 'INVALID_PARAMETER',
  INVALID_COORDINATES: 'INVALID_COORDINATES',
  MISSING_PARAMETER: 'MISSING_PARAMETER',
  INVALID_CURSOR: 'INVALID_CURSOR',
  // 401
  MISSING_API_KEY: 'MISSING_API_KEY',
  INVALID_API_KEY: 'INVALID_API_KEY',
  // 403
  FORBIDDEN: 'FORBIDDEN',
  COUNTRY_NOT_ENABLED: 'COUNTRY_NOT_ENABLED',
  FEATURE_DISABLED: 'FEATURE_DISABLED',
  // 404
  RESOURCE_NOT_FOUND: 'RESOURCE_NOT_FOUND',
  // 422
  NO_ROUTE_FOUND: 'NO_ROUTE_FOUND',
  LOCATION_NOT_COVERED: 'LOCATION_NOT_COVERED',
  // 429
  RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',
  // 500 / 503
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  ROUTING_ENGINE_UNAVAILABLE: 'ROUTING_ENGINE_UNAVAILABLE',
  GEOCODING_ENGINE_UNAVAILABLE: 'GEOCODING_ENGINE_UNAVAILABLE',
  TILES_NOT_READY: 'TILES_NOT_READY',
} as const;

export type PublicErrorCodeValue =
  (typeof PublicErrorCode)[keyof typeof PublicErrorCode];
