import {
  PublicApiError,
  PublicErrorCode,
  type PublicErrorCodeValue,
} from '../public-api.errors';

const MAX_POINTS = 1000;
/**
 * More than a drive across Africa. PostGIS measures along the globe: it cannot
 * draw a line between two opposite points, 20,000 km apart.
 */
const MAX_KILOMETERS = 15_000;
const EARTH_RADIUS_KM = 6371;

type Position = [lng: number, lat: number];

/** Checks the GeoJSON LineString of a route, before the database reads it. */
export function parseRoute(route: {
  type?: unknown;
  coordinates?: unknown;
}): Position[] {
  const points = route?.coordinates;
  if (
    route?.type !== 'LineString' ||
    !Array.isArray(points) ||
    points.length < 2 ||
    points.length > MAX_POINTS
  ) {
    throw refused(
      PublicErrorCode.INVALID_PARAMETER,
      `\`route\` must be a GeoJSON LineString with 2 to ${MAX_POINTS} [lng, lat] points.`,
    );
  }

  const line = points.map((pair: unknown, index): Position => {
    const [lng, lat] = Array.isArray(pair) ? pair.map(Number) : [];
    if (!(Math.abs(lng) <= 180 && Math.abs(lat) <= 90)) {
      throw refused(
        PublicErrorCode.INVALID_COORDINATES,
        `Invalid coordinate at route.coordinates[${index}]: expected [lng, lat] in degrees.`,
      );
    }
    return [lng, lat];
  });

  let kilometers = 0;
  for (let i = 1; i < line.length; i++) {
    kilometers += distance(line[i - 1], line[i]);
  }
  if (kilometers > MAX_KILOMETERS) {
    throw refused(
      PublicErrorCode.INVALID_PARAMETER,
      `\`route\` is limited to ${MAX_KILOMETERS} km.`,
    );
  }
  return line;
}

function distance([lngA, latA]: Position, [lngB, latB]: Position): number {
  const radians = Math.PI / 180;
  const half =
    Math.sin(((latB - latA) * radians) / 2) ** 2 +
    Math.cos(latA * radians) *
      Math.cos(latB * radians) *
      Math.sin(((lngB - lngA) * radians) / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(half)));
}

function refused(code: PublicErrorCodeValue, message: string): PublicApiError {
  return PublicApiError.badRequest(code, message, 'route');
}
