import { numberSetting } from '../../settings/number-settings';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import type { AvoidFeature, RoutePoint, TransportMode } from './routing.types';

export const DIRECTIONS_MODES: TransportMode[] = [
  'driving',
  'motorcycle',
  'tricycle',
  'truck',
  'walking',
  'cycling',
];

export const AVOID_FEATURES: readonly AvoidFeature[] = [
  'tolls',
  'ferries',
  'highways',
  'unpaved',
];

function asPrimitiveText(raw: unknown): string {
  if (
    typeof raw === 'string' ||
    typeof raw === 'number' ||
    typeof raw === 'boolean'
  ) {
    return String(raw);
  }
  return '';
}

export function parseDirectionsMode(raw: unknown): TransportMode {
  if (raw === undefined || raw === null || raw === '') return 'driving';
  const value = asPrimitiveText(raw).toLowerCase() as TransportMode;
  if (!DIRECTIONS_MODES.includes(value)) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `\`mode\` must be one of: ${DIRECTIONS_MODES.join(', ')}.`,
      'mode',
    );
  }
  return value;
}

export function parseAvoid(raw: unknown): AvoidFeature[] {
  if (raw === undefined || raw === null || raw === '') return [];
  const items = Array.isArray(raw)
    ? raw.map((v) => asPrimitiveText(v).trim().toLowerCase())
    : asPrimitiveText(raw)
        .split(',')
        .map((v) => v.trim().toLowerCase());
  const cleaned = [...new Set(items.filter(Boolean))];
  for (const item of cleaned) {
    if (!(AVOID_FEATURES as readonly string[]).includes(item)) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        `\`avoid\` value "${item}" is invalid. Supported: ${AVOID_FEATURES.join(', ')}.`,
        'avoid',
      );
    }
  }
  return cleaned as AvoidFeature[];
}

export function parseDepartureTime(raw: unknown): Date | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const parsed = new Date(asPrimitiveText(raw));
  if (Number.isNaN(parsed.getTime())) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      '`departure_time` must be a valid ISO 8601 timestamp.',
      'departure_time',
    );
  }
  return parsed;
}

export function parseWaypoints(raw: unknown): RoutePoint[] {
  if (!Array.isArray(raw) || raw.length < 2) {
    throw PublicApiError.badRequest(
      PublicErrorCode.MISSING_PARAMETER,
      '`waypoints` must contain at least two points.',
      'waypoints',
    );
  }
  const max = numberSetting('OAM_MAX_WAYPOINTS');
  if (raw.length > max) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `\`waypoints\` is limited to ${max} points.`,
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
          `Point ${index} in \`waypoints\` is invalid.`,
          'waypoints',
        );
      }
      return { latitude: lat, longitude: lng };
    },
  );
}
