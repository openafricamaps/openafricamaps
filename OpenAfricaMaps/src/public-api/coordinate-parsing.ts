import { PublicApiError, PublicErrorCode } from './public-api.errors';
import type { LatLng, BoundingBox } from './coordinates.types';

export function parseLatLng(raw: unknown, field: string): LatLng {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    throw PublicApiError.badRequest(
      PublicErrorCode.MISSING_PARAMETER,
      `\`${field}\` est requis, au format « latitude,longitude » (ex. 12.6392,-8.0028).`,
      field,
    );
  }

  const parts = raw.split(',').map((p) => p.trim());
  if (parts.length !== 2) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_COORDINATES,
      `\`${field}\` doit contenir exactement deux nombres séparés par une virgule : « latitude,longitude ».`,
      field,
    );
  }

  const latitude = Number(parts[0]);
  const longitude = Number(parts[1]);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_COORDINATES,
      `\`${field}\` contient une valeur non numérique.`,
      field,
    );
  }
  if (latitude < -90 || latitude > 90) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_COORDINATES,
      `La latitude doit être comprise entre -90 et 90 (reçu : ${latitude}). Rappel : l'ordre est « latitude,longitude ».`,
      field,
    );
  }
  if (longitude < -180 || longitude > 180) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_COORDINATES,
      `La longitude doit être comprise entre -180 et 180 (reçu : ${longitude}).`,
      field,
    );
  }

  return { latitude, longitude };
}

export function parseOptionalLatLng(
  raw: unknown,
  field: string,
): LatLng | null {
  if (raw === undefined || raw === null || raw === '') return null;
  return parseLatLng(raw, field);
}

/** Emprise au format « ouest,sud,est,nord ». */
export function parseBbox(raw: unknown, field = 'bbox'): BoundingBox | null {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw !== 'string') {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `\`${field}\` doit être une chaîne « ouest,sud,est,nord ».`,
      field,
    );
  }

  const nums = raw.split(',').map((p) => Number(p.trim()));
  if (nums.length !== 4 || nums.some((n) => !Number.isFinite(n))) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `\`${field}\` doit contenir quatre nombres : « ouest,sud,est,nord ».`,
      field,
    );
  }

  const [west, south, east, north] = nums;
  if (south > north) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `Dans \`${field}\`, « sud » doit être inférieur à « nord ».`,
      field,
    );
  }
  // Une emprise inversée en longitude désigne une zone traversant
  // l'antiméridien. Aucun pays couvert n'est concerné : on rejette
  // explicitement plutôt que de renvoyer un résultat silencieusement vide.
  if (west > east) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `Dans \`${field}\`, « ouest » doit être inférieur à « est ». Les emprises traversant l'antiméridien ne sont pas prises en charge.`,
      field,
    );
  }

  return { west, south, east, north };
}
