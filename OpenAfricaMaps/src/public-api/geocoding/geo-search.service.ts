import { Injectable } from '@nestjs/common';

import { PublicGeoService } from '../public-geo.service';
import { PublicPlacesService } from '../public-places.service';
import { GeocodingService } from './geocoding.service';
import { composeGeocode, type GeocodeParams } from './geo-search-geocode';
import {
  composeUnifiedSearch,
  type UnifiedSearchParams,
} from './geo-search-unified';
import { MIN_AUTOCOMPLETE_LENGTH, type GeoMatch } from './geo-match.types';
import { computeMatchedSubstrings } from './local/local-query';
import type { LatLng } from '../coordinates';

export type { GeoMatch } from './geo-match.types';
export { MIN_AUTOCOMPLETE_LENGTH } from './geo-match.types';

/**
 * Composition des deux sources de recherche de OpenAfricaMaps.
 *
 * DEUX SOURCES, ET C'EST VOULU :
 *
 *  1. **L'index OpenAfricaMaps** (`geo_names` : pays, aires administratives, localités)
 *     fait AUTORITÉ sur le découpage du territoire. C'est lui qui garantit
 *     qu'un quartier proposé à la saisie est le même que celui auquel un
 *     commerce sera rattaché — la cohérence dont dépend `geocode/reverse`.
 *
 *  2. **Le moteur d'adresses** (OpenStreetMap) connaît les rues, les numéros
 *     et les points d'intérêt, que notre base ne contient pas.
 *
 * L'ordre n'est jamais inversé : nos propres données passent devant. La
 * composition elle-même vit dans `geo-search-geocode.ts` et
 * `geo-search-unified.ts` ; ce service n'en est que la façade injectable.
 */
@Injectable()
export class GeoSearchService {
  constructor(
    private readonly geo: PublicGeoService,
    private readonly places: PublicPlacesService,
    private readonly geocoding: GeocodingService,
  ) {}

  geocode(params: GeocodeParams): Promise<GeoMatch[]> {
    return composeGeocode(this.geo, this.geocoding, params);
  }

  /**
   * Suggestions pendant la frappe.
   *
   * Même composition que `geocode`, mais taillée pour la latence : la requête
   * est courte, incomplète, et sera remplacée à la frappe suivante. Le seuil de
   * trois caractères et le cache du service font le reste — c'est ce qui rend
   * l'autocomplétion tenable sur un moteur limité à une requête par seconde.
   */
  async autocomplete(params: GeocodeParams): Promise<GeoMatch[]> {
    if (params.query.trim().length < MIN_AUTOCOMPLETE_LENGTH) {
      return [];
    }
    const results = await this.geocode(params);
    return results.map((match) => {
      const target = match.displayName ?? match.name;
      const spans = computeMatchedSubstrings(target, params.query);
      return spans.length > 0 ? { ...match, matchedSubstrings: spans } : match;
    });
  }

  search(params: UnifiedSearchParams) {
    return composeUnifiedSearch(this.places, this.geocoding, params);
  }

  /**
   * Détail de rue d'un point — le complément que notre base ne contient pas.
   *
   * Volontairement tolérant : si le moteur est indisponible, le géocodage
   * inverse doit continuer de répondre avec son rattachement administratif,
   * qui est l'essentiel. Une rue manquante dégrade la réponse ; une erreur la
   * détruirait.
   */
  async streetDetail(point: LatLng): Promise<{
    road?: string;
    houseNumber?: string;
    postcode?: string;
    displayName?: string;
  } | null> {
    try {
      const result = await this.geocoding.reverse(
        point.latitude,
        point.longitude,
      );
      if (!result) return null;

      return {
        road: result.address?.road,
        houseNumber: result.address?.houseNumber,
        postcode: result.address?.postcode,
        displayName: result.displayName || undefined,
      };
    } catch {
      return null;
    }
  }
}
