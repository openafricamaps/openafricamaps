import { PublicPlacesService } from '../public-places.service';
import { GeocodingService } from './geocoding.service';
import { toAddressMatch } from './geo-match.mapper';
import { countryCodesFor } from './geo-search-country-codes';
import type { LatLng } from '../coordinates';

export interface UnifiedSearchParams {
  query: string;
  limit: number;
  near?: LatLng | null;
  radiusMeters?: number;
  countryCode?: string;
  worldwide?: boolean;
}

/**
 * Recherche unifiée : les lieux OpenAfricaMaps ET les adresses.
 *
 * POURQUOI UN ENDPOINT SÉPARÉ, alors que `/places` refuse d'avoir un `/search`
 * jumeau : il ne s'agit pas ici des mêmes données filtrées autrement, mais de
 * DEUX JEUX DE DONNÉES distincts réunis dans une seule réponse. Un développeur
 * qui construit une barre de recherche ne veut pas orchestrer deux appels et
 * fusionner lui-même — c'est précisément le travail que l'API doit absorber.
 */
export async function composeUnifiedSearch(
  places: PublicPlacesService,
  geocoding: GeocodingService,
  params: UnifiedSearchParams,
) {
  // Les deux sources sont indépendantes : les lancer en parallèle évite
  // d'additionner leurs latences.
  const [placePage, addresses] = await Promise.all([
    places.list({
      query: params.query,
      near: params.near,
      radiusMeters: params.radiusMeters,
      countryCode: params.countryCode,
      limit: params.limit,
    }),
    geocoding.searchOrEmpty(params.query, {
      limit: params.limit,
      bias: params.near ?? undefined,
      countryCodes: countryCodesFor(params),
    }),
  ]);

  return {
    places: placePage.places,
    addresses: addresses.map(toAddressMatch),
  };
}
