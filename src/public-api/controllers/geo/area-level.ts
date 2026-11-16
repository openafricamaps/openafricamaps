import { PublicApiError, PublicErrorCode } from '../../public-api.errors';

/** Valide et convertit `?level=` — 1 à 4 (ADM1 à ADM4), absent si non fourni. */
export function parseAreaLevel(raw: string | undefined): number | undefined {
  if (raw === undefined || raw === '') return undefined;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 4) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      '`level` doit être un entier entre 1 et 4.',
      'level',
    );
  }
  return parsed;
}
