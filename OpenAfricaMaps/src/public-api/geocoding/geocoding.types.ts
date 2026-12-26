/**
 * Contrat de géocodage de l'API publique OpenAfricaMaps : contrôleurs,
 * sérialiseurs et SDK ne dépendent que de ces types.
 */

/** Découpage administratif normalisé d'un résultat. */
export interface GeocodingAddress {
  houseNumber?: string;
  road?: string;
  neighbourhood?: string;
  suburb?: string;
  city?: string;
  municipality?: string;
  county?: string;
  state?: string;
  country?: string;
  /** Code ISO 3166-1 alpha-2 en minuscules (`ml`, `sn`, …). */
  countryCode?: string;
  postcode?: string;
}

/** Un lieu géocodé, dans la forme que sert l'API publique. */
export interface GeocodingResult {
  /** Identifiant de l'objet trouvé (`place:…`, `street:…`). */
  providerId?: string;
  /** Libellé complet, prêt à afficher. */
  displayName: string;
  latitude: number;
  longitude: number;
  /** Type fin du lieu (`city`, `pharmacy`, `residential`, …). */
  type?: string;
  /** Famille du lieu (`place`, `highway`, `amenity`, …). */
  category?: string;
  address?: GeocodingAddress;
  /** `[minLat, maxLat, minLon, maxLon]`. */
  boundingBox?: [number, number, number, number];
}

/** Options de recherche. Les défauts viennent de la configuration du moteur. */
export interface GeocodingSearchOptions {
  limit?: number;
  /**
   * Codes pays ISO auxquels restreindre la recherche.
   * `null` lève explicitement la restriction (recherche internationale) ;
   * `undefined` laisse le défaut de configuration s'appliquer.
   */
  countryCodes?: string[] | null;
  /** Position de l'appelant : privilégie les résultats proches sans exclure les autres. */
  bias?: { latitude: number; longitude: number };
  /** Langue des libellés (défaut : `fr`). */
  language?: string;
}

/** Options de géocodage inverse. */
export interface GeocodingReverseOptions {
  /** Granularité : 18 ≈ bâtiment, 14 ≈ quartier, 10 ≈ ville. */
  zoom?: number;
  language?: string;
}
