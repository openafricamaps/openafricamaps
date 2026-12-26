import { normalizeLimit } from '../pagination';
import { parseOptionalLatLng, parseBbox } from '../coordinates';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import {
  PLACE_SOURCES,
  type PlaceQuery,
  type PlaceSource,
} from './place-query.types';

/** Construit les paramètres de `PublicPlacesService.list()` à partir de `GET /places`. */
export function parsePlacesListQuery(
  query: Record<string, string>,
): PlaceQuery {
  const near = parseOptionalLatLng(query.near, 'near');
  const bbox = parseBbox(query.bbox);

  let radiusMeters: number | undefined;
  if (query.radius !== undefined && query.radius !== '') {
    const parsed = Number(query.radius);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        '`radius` doit être un nombre de mètres positif.',
        'radius',
      );
    }
    radiusMeters = parsed;
  }

  if (radiusMeters !== undefined && !near) {
    throw PublicApiError.badRequest(
      PublicErrorCode.MISSING_PARAMETER,
      '`radius` nécessite `near`. Exemple : near=12.6392,-8.0028&radius=2000',
      'near',
    );
  }

  return {
    countryCode: query.country,
    areaId: query.area,
    localityId: query.locality,
    categorySlug: query.category,
    source: parseSource(query.source),
    query: query.q,
    near,
    radiusMeters,
    bbox,
    openNow: query.openNow === 'true' || query.open_now === 'true',
    limit: normalizeLimit(query.limit),
    cursor: query.cursor,
  };
}

function parseSource(raw: string | undefined): PlaceSource | undefined {
  if (!raw) return undefined;
  const source = PLACE_SOURCES.find((known) => known === raw.toLowerCase());
  if (!source) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `\`source\` must be one of: ${PLACE_SOURCES.join(', ')}.`,
      'source',
    );
  }
  return source;
}
