import type { GeocodingResult } from './geocoding.types';
import type { LatLng } from '../coordinates';

export interface MatchedSubstring {
  offset: number;
  length: number;
}

/** Un résultat de recherche, quelle que soit sa provenance. */
export interface GeoMatch {
  /** `local` pour notre index, `osm` pour le moteur d'adresses. */
  source: 'local' | 'osm';
  /** `country`, `admin_area`, `locality`, `plus_code` côté OpenAfricaMaps ; le type OSM sinon. */
  type: string;
  /** Identifiant OpenAfricaMaps, ou identifiant du moteur (`node/4281287094`). */
  id: string | null;
  /** Libellé court. */
  name: string;
  /** Libellé complet et situé, quand la source en fournit un. */
  displayName?: string;
  countryCode: string | null;
  location: LatLng | null;
  /** 0 à 1. Les résultats OpenAfricaMaps portent leur score de similarité. */
  confidence: number | null;
  address?: GeocodingResult['address'];
  matchedSubstrings?: MatchedSubstring[];
}

/** En dessous, une suggestion n'a pas de sens : « ba » remonterait le pays entier. */
export const MIN_AUTOCOMPLETE_LENGTH = 3;
