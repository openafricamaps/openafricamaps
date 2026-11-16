import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import type { RoutePoint, TransportMode } from './routing.types';

export const DIRECTIONS_MODES: TransportMode[] = [
  'driving',
  'motorcycle',
  'tricycle',
  'truck',
];

export const MAX_WAYPOINTS = 25;

export function parseDirectionsMode(raw: unknown): TransportMode {
  if (raw === undefined || raw === null || raw === '') return 'driving';
  const value = String(raw).toLowerCase() as TransportMode;
  if (!DIRECTIONS_MODES.includes(value)) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `\`mode\` doit valoir : ${DIRECTIONS_MODES.join(', ')}.`,
      'mode',
    );
  }
  return value;
}

export function parseWaypoints(raw: unknown): RoutePoint[] {
  if (!Array.isArray(raw) || raw.length < 2) {
    throw PublicApiError.badRequest(
      PublicErrorCode.MISSING_PARAMETER,
      '`waypoints` doit contenir au moins deux points.',
      'waypoints',
    );
  }
  if (raw.length > MAX_WAYPOINTS) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `\`waypoints\` est limité à ${MAX_WAYPOINTS} points.`,
      'waypoints',
    );
  }

  return raw.map(
    (point: { latitude?: unknown; longitude?: unknown }, index) => {
      const lat = Number(point?.latitude);
      const lng = Number(point?.longitude);
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        throw PublicApiError.badRequest(
          PublicErrorCode.INVALID_COORDINATES,
          `Le point ${index} de \`waypoints\` est invalide.`,
          'waypoints',
        );
      }
      return { latitude: lat, longitude: lng };
    },
  );
}
