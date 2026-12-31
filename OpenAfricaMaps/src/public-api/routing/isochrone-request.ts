import { numberSetting } from '../../settings/number-settings';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import type { TransportMode } from './routing.types';

/** Modes acceptés. Le moteur en refuse un qu'il ne sait pas servir. */
export const ISOCHRONE_MODES: TransportMode[] = [
  'driving',
  'motorcycle',
  'tricycle',
  'truck',
  'walking',
  'cycling',
];

/**
 * Plafonds des contours.
 *
 * 60 minutes en voiture couvrent déjà bien au-delà du Grand Bamako, et la
 * grille d'échantillonnage y perd toute finesse. Cinq contours suffisent à
 * toute lecture cartographique — au-delà, les anneaux se confondent à l'œil.
 */
export const MAX_CONTOURS = 5;
export const MIN_CONTOUR_MINUTES = 1;

/** `5,10,15` vers une liste de minutes, triée et dédoublonnée. */
export function parseContours(raw: string | undefined): number[] {
  const value = (raw ?? '').trim();
  if (!value) {
    throw PublicApiError.badRequest(
      PublicErrorCode.MISSING_PARAMETER,
      '`contours` est requis : des durées en minutes séparées par des virgules, par exemple 5,10,15.',
      'contours',
    );
  }

  const max = numberSetting('OAM_MAX_ISOCHRONE_MINUTES');
  const parts = value.split(',').filter((p) => p.trim() !== '');
  const minutes = parts.map((part) => {
    const parsed = Number(part.trim());
    if (
      !Number.isInteger(parsed) ||
      parsed < MIN_CONTOUR_MINUTES ||
      parsed > max
    ) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        `Chaque contour doit être un entier de ${MIN_CONTOUR_MINUTES} à ${max} minutes (reçu : « ${part.trim()} »).`,
        'contours',
      );
    }
    return parsed;
  });

  const unique = [...new Set(minutes)].sort((a, b) => a - b);
  if (unique.length > MAX_CONTOURS) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `\`contours\` est limité à ${MAX_CONTOURS} valeurs distinctes.`,
      'contours',
    );
  }

  return unique;
}

export function parseIsochroneMode(raw: string | undefined): TransportMode {
  if (raw === undefined || raw === '') return 'driving';
  const value = raw.toLowerCase() as TransportMode;
  if (!ISOCHRONE_MODES.includes(value)) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `\`mode\` doit valoir : ${ISOCHRONE_MODES.join(', ')}.`,
      'mode',
    );
  }
  return value;
}
