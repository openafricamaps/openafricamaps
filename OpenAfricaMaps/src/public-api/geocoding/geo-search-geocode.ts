import { PublicGeoService } from '../public-geo.service';
import { GeocodingService } from './geocoding.service';
import { toAddressMatch } from './geo-match.mapper';
import { countryCodesFor } from './geo-search-country-codes';
import type { GeoMatch } from './geo-match.types';
import { normalizeQuery, typeQuery } from './local/local-query';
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
 * Direct geocoding: resolves full/short Plus Codes first, then combines the
 * OpenAfricaMaps territorial index (`geo_names`) and the local OSM street/POI
 * engine.
 *
 * When the query explicitly names a POI category (e.g. "hôpital point g",
 * "aéroport bamako sénou", "pharmacie badalabougou"), matching places are
 * queried and ranked first so a generic locality or region never hides the
 * requested facility. For place/neighbourhood names ("aci 2000",
 * "kalabancoura"), `geo_names` stays authoritative.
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

  const isCategoryQuery = typeQuery(normalizeQuery(params.query)) !== null;

  if (isCategoryQuery) {
    const addresses = await geocoding.searchOrEmpty(params.query, {
      limit: params.limit,
      bias: params.bias ?? undefined,
      countryCodes: countryCodesFor(params),
    });
    const placeMatches = addresses.map(toAddressMatch);
    if (placeMatches.length >= params.limit) {
      return placeMatches.slice(0, params.limit);
    }
    const own = await geo.forwardGeocode({
      query: params.query,
      countryCode: params.countryCode,
      lang: params.lang,
      limit: params.limit - placeMatches.length,
      bias: params.bias,
    });
    const territorial: GeoMatch[] = own.map((row) => ({
      source: 'local',
      type: row.type,
      id: row.id,
      name: row.name,
      countryCode: row.countryCode,
      location: row.location,
      confidence: row.confidence,
    }));
    return [...placeMatches, ...territorial].slice(0, params.limit);
  }

  const own = await geo.forwardGeocode({
    query: params.query,
    countryCode: params.countryCode,
    lang: params.lang,
    limit: params.limit,
    bias: params.bias,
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
