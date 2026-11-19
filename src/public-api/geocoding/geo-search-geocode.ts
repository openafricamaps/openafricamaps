import { PublicGeoService } from '../public-geo.service';
import { GeocodingService } from './geocoding.service';
import { toAddressMatch } from './geo-match.mapper';
import { countryCodesFor } from './geo-search-country-codes';
import type { GeoMatch } from './geo-match.types';
import type { LatLng } from '../coordinates';
import {
  decodePlusCode,
  isFullPlusCode,
  isShortPlusCode,
  recoverNearestPlusCode,
} from './plus-code';

export interface GeocodeParams {
  query: string;
  countryCode?: string;
  lang?: string;
  limit: number;
  bias?: LatLng | null;
  /** `true` pour lever la restriction pays du moteur d'adresses. */
  worldwide?: boolean;
}

/**
 * Direct geocoding: resolves full/short Plus Codes first, then OpenAfricaMaps
 * territorial index (`geo_names`), then local OSM street/place engine.
 */
export async function composeGeocode(
  geo: PublicGeoService,
  geocoding: GeocodingService,
  params: GeocodeParams,
): Promise<GeoMatch[]> {
  const plusMatch = await tryPlusCodeMatch(geo, params);
  if (plusMatch) {
    return [plusMatch];
  }

  const own = await geo.forwardGeocode({
    query: params.query,
    countryCode: params.countryCode,
    lang: params.lang,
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

async function tryPlusCodeMatch(
  geo: PublicGeoService,
  params: GeocodeParams,
): Promise<GeoMatch | null> {
  const trimmed = params.query.trim();
  let fullCode: string | null = null;
  if (isFullPlusCode(trimmed)) {
    fullCode = trimmed.toUpperCase();
  } else if (isShortPlusCode(trimmed) && params.bias) {
    fullCode = recoverNearestPlusCode(
      trimmed,
      params.bias.latitude,
      params.bias.longitude,
    );
  }
  if (!fullCode) return null;

  const decoded = decodePlusCode(fullCode);
  const location = {
    latitude: decoded.latitude,
    longitude: decoded.longitude,
  };

  let countryCode: string | null = params.countryCode?.toLowerCase() ?? null;
  let displayName = fullCode;
  try {
    const rev = await geo.reverseGeocode(location);
    countryCode = rev.country.code.toLowerCase();
    const parts = [fullCode, rev.locality?.name, rev.country.name].filter(
      Boolean,
    );
    displayName = parts.join(', ');
  } catch {
    // Plus Codes work globally even outside imported countries.
  }

  return {
    source: 'local',
    type: 'plus_code',
    id: `olc:${fullCode}`,
    name: fullCode,
    displayName,
    countryCode,
    location,
    confidence: 1,
  };
}
