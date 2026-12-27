import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import type { MapMatchPoint } from '../../routing/routing-operations.types';
import { MAX_MATCH_POINTS } from './routing-params';

/** Corps de `POST /map-matching`, tel que le client l'envoie. */
export interface MapMatchBody {
  path?: Array<{
    latitude?: number;
    longitude?: number;
    timestamp?: number;
    accuracyMeters?: number;
  }>;
  mode?: string;
}

/** Schéma Swagger du corps de `POST /map-matching`. */
export const MAP_MATCH_BODY_SCHEMA = {
  type: 'object',
  required: ['path'],
  properties: {
    path: {
      type: 'array',
      minItems: 2,
      example: [
        { latitude: 12.6392, longitude: -8.0028, timestamp: 1757000000 },
        { latitude: 12.6395, longitude: -8.0031, timestamp: 1757000010 },
      ],
    },
    mode: { type: 'string', example: 'driving' },
  },
};

/** Trace du corps vers des points validés, horodatages et précision compris. */
export function parseMatchPath(raw: MapMatchBody['path']): MapMatchPoint[] {
  if (!Array.isArray(raw) || raw.length < 2) {
    throw PublicApiError.badRequest(
      PublicErrorCode.MISSING_PARAMETER,
      '`path` doit contenir au moins deux points.',
      'path',
    );
  }
  if (raw.length > MAX_MATCH_POINTS) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `\`path\` est limité à ${MAX_MATCH_POINTS} points.`,
      'path',
    );
  }

  const path: MapMatchPoint[] = raw.map((point, index) => {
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
        `Le point ${index} de \`path\` est invalide.`,
        'path',
      );
    }
    return {
      latitude: lat,
      longitude: lng,
      timestamp:
        typeof point.timestamp === 'number' ? point.timestamp : undefined,
      accuracyMeters:
        typeof point.accuracyMeters === 'number'
          ? point.accuracyMeters
          : undefined,
    };
  });

  checkTimes(path);
  return path;
}

/** Plus grande heure que le moteur sait lire : l'an 2106. */
const LAST_SECOND = 2 ** 32 - 1;

/** Le moteur refuse ces heures, ce qui passerait pour une panne du service. */
function checkTimes(path: readonly MapMatchPoint[]): void {
  // Une heure manque : aucune n'est envoyée au moteur.
  if (path.some(({ timestamp }) => timestamp === undefined)) return;
  path.forEach(({ timestamp = 0 }, index) => {
    if (timestamp < 0 || timestamp > LAST_SECOND) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        `L'heure du point ${index} de \`path\` est invalide : \`timestamp\` est une heure UNIX en secondes, pas en millisecondes.`,
        'path',
      );
    }
    if (index > 0 && timestamp < (path[index - 1].timestamp ?? 0)) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        `L'heure du point ${index} de \`path\` précède celle du point ${index - 1} : donnez les points dans l'ordre du parcours.`,
        'path',
      );
    }
  });
}
