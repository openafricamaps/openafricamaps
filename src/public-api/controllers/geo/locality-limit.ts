import { normalizeLimit } from '../../pagination';

/**
 * Une réponse chargée de polygones ne se pagine pas comme une liste de noms :
 * le plafond est abaissé (défaut 200, max 500) pour qu'un `limit=100`
 * involontaire ne renvoie pas plusieurs mégaoctets de géométrie.
 */
export function localityLimit(
  rawLimit: string | undefined,
  withGeometry: boolean,
): number {
  if (!withGeometry) return normalizeLimit(rawLimit);

  const requested =
    rawLimit !== undefined && rawLimit !== '' ? Number(rawLimit) : 200;
  const fallback =
    Number.isFinite(requested) && requested > 0 ? Math.floor(requested) : 200;
  return Math.min(fallback, 500);
}
