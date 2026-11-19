import { parseLatLng } from '../../coordinates';
import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import {
  SUPPORTED_LANGUAGES,
  type InstructionLanguage,
} from '../../routing/instructions';
import type { RoutePoint, TransportMode } from '../../routing/routing.types';

/**
 * Les services bâtis sur le moteur d'itinéraires : ETA, matrice, recalage,
 * navigation.
 *
 * Tous partagent la portée `directions:read` — c'est le même moteur, la même
 * donnée, et la même nature de coût. Créer une portée par endpoint obligerait à
 * migrer tous les plans en base avant qu'une seule clé existante puisse s'en
 * servir.
 */

const MODES: TransportMode[] = [
  'driving',
  'motorcycle',
  'tricycle',
  'truck',
  'walking',
  'cycling',
];

/** Au-delà, une matrice devient une facture surprise plutôt qu'une requête. */
export const MAX_MATRIX_SIDE = 25;
export const MAX_MATRIX_CELLS = 300;
/** Au-delà, une trace relève d'un traitement par lot, pas d'un appel synchrone. */
export const MAX_MATCH_POINTS = 100;

export function parseMode(raw: string | undefined): TransportMode {
  if (raw === undefined || raw === '') return 'driving';
  const value = raw.toLowerCase() as TransportMode;
  if (!MODES.includes(value)) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `\`mode\` doit valoir : ${MODES.join(', ')}.`,
      'mode',
    );
  }
  return value;
}

export function parseLanguage(raw: string | undefined): InstructionLanguage {
  if (raw === undefined || raw === '') return 'fr';
  const value = raw.toLowerCase();
  if (!SUPPORTED_LANGUAGES.includes(value as InstructionLanguage)) {
    // Dire quelles langues existent vaut mieux que de servir du français à qui
    // demande de l'anglais : le développeur découvrirait la substitution en
    // production, chez ses utilisateurs.
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `\`language\` doit valoir : ${SUPPORTED_LANGUAGES.join(', ')}.`,
      'language',
    );
  }
  return value as InstructionLanguage;
}

/** `12.6392,-8.0028;12.65,-7.98` vers une liste de points. */
export function parsePointList(
  raw: string | undefined,
  field: string,
  max: number,
): RoutePoint[] {
  const value = (raw ?? '').trim();
  if (!value) {
    throw PublicApiError.badRequest(
      PublicErrorCode.MISSING_PARAMETER,
      `\`${field}\` est requis. Format : lat,lng;lat,lng`,
      field,
    );
  }

  const parts = value.split(';').filter((p) => p.trim() !== '');
  if (parts.length > max) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `\`${field}\` est limité à ${max} points.`,
      field,
    );
  }

  return parts.map((part, index) => parseLatLng(part, `${field}[${index}]`));
}
