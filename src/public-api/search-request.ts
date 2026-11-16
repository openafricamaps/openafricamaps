import { normalizeLimit } from './pagination';
import { parseOptionalLatLng } from './coordinates';
import { PublicApiError, PublicErrorCode } from './public-api.errors';
import { parseFlag } from './controllers/geocode/query-flags';
import type { UnifiedSearchParams } from './geocoding/geo-search-unified';

/** Construit les paramètres de `GeoSearchService.search()` à partir de `GET /search`. */
export function parseUnifiedSearchQuery(
  query: Record<string, string>,
): UnifiedSearchParams {
  const q = (query.q ?? '').trim();
  if (!q) {
    throw PublicApiError.badRequest(
      PublicErrorCode.MISSING_PARAMETER,
      '`q` est requis.',
      'q',
    );
  }

  const near = parseOptionalLatLng(query.near, 'near');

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
    query: q,
    limit: normalizeLimit(query.limit),
    near,
    radiusMeters,
    countryCode: query.country,
    worldwide: parseFlag(query.worldwide),
  };
}
