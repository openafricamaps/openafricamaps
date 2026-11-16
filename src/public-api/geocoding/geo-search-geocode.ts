import { PublicGeoService } from '../public-geo.service';
import { GeocodingService } from './geocoding.service';
import { toAddressMatch } from './geo-match.mapper';
import { countryCodesFor } from './geo-search-country-codes';
import type { GeoMatch } from './geo-match.types';
import type { LatLng } from '../coordinates';

export interface GeocodeParams {
  query: string;
  countryCode?: string;
  limit: number;
  bias?: LatLng | null;
  /** `true` pour lever la restriction pays du moteur d'adresses. */
  worldwide?: boolean;
}

/**
 * Géocodage direct : un nom vers des coordonnées.
 *
 * L'index OpenAfricaMaps répond d'abord ; le moteur d'adresses complète jusqu'à la
 * limite demandée. Un développeur qui cherche « Badalabougou » obtient donc
 * notre quartier, et celui qui cherche « Avenue Modibo Keïta » obtient sa rue
 * — sans avoir à savoir laquelle des deux sources la détient.
 */
export async function composeGeocode(
  geo: PublicGeoService,
  geocoding: GeocodingService,
  params: GeocodeParams,
): Promise<GeoMatch[]> {
  const own = await geo.forwardGeocode({
    query: params.query,
    countryCode: params.countryCode,
    limit: params.limit,
  });

  const matches: GeoMatch[] = own.map((row) => ({
    source: 'local',
    type: row.type,
    id: row.id,
    name: row.name,
    countryCode: row.countryCode,
    location: row.location,
    confidence: row.confidence,
  }));

  if (matches.length >= params.limit) return matches;

  const addresses = await geocoding.searchOrEmpty(params.query, {
    limit: params.limit - matches.length,
    bias: params.bias ?? undefined,
    countryCodes: countryCodesFor(params),
  });

  return [...matches, ...addresses.map(toAddressMatch)].slice(0, params.limit);
}
