import { PublicApiError, PublicErrorCode } from './public-api.errors';

/**
 * Pagination par CURSEUR, et non par offset.
 *
 * `OFFSET` sur un tri spatial est le mur classique : le coût croît avec le
 * numéro de page. Pire, il est aujourd'hui couplé à `COUNT(*) OVER()`, calculé
 * sur l'ensemble du résultat À CHAQUE page (voir prisma.service.ts).
 *
 * Le curseur est opaque par conception : son contenu est un détail
 * d'implémentation que les clients ne doivent jamais analyser, ce qui laisse la
 * liberté d'en changer sans rompre la compatibilité.
 */

export interface CursorPayload {
  /** Dernier identifiant émis — clé de reprise stable. */
  id: string;
  /** Valeur de tri secondaire (distance, pertinence, date). */
  sort?: number | string;
}

export function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeCursor(cursor: string): CursorPayload {
  try {
    const parsed = JSON.parse(
      Buffer.from(cursor, 'base64url').toString('utf8'),
    ) as CursorPayload;
    if (!parsed || typeof parsed.id !== 'string')
      throw new Error('forme invalide');
    return parsed;
  } catch {
    throw invalidCursor();
  }
}

export function invalidCursor(): PublicApiError {
  return PublicApiError.badRequest(
    PublicErrorCode.INVALID_CURSOR,
    "Le curseur fourni est invalide. Utilisez la valeur `meta.nextCursor` renvoyée par l'appel précédent.",
    'cursor',
  );
}

export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

export function normalizeLimit(
  raw: unknown,
  defaultLimit = DEFAULT_LIMIT,
  maxLimit = MAX_LIMIT,
): number {
  if (raw === undefined || raw === null || raw === '') return defaultLimit;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 1) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      '`limit` doit être un entier positif.',
      'limit',
    );
  }
  return Math.min(Math.floor(value), maxLimit);
}
