/**
 * Contrat de géocodage de l'API publique OpenAfricaMaps.
 *
 * Même principe que `routing.types.ts` : les contrôleurs, les sérialiseurs et
 * le SDK ne connaissent QUE ce fichier. Nominatim aujourd'hui, une instance
 * auto-hébergée demain, un autre moteur ensuite — le changement s'arrête à
 * l'implémentation de `GeocodingProvider`.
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
  /** Identifiant chez le moteur (`node/4281287094`), quand il en donne un. */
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

/**
 * Le port qu'implémente chaque moteur.
 *
 * `name` sert aux journaux et à la clé de cache : deux moteurs ne doivent
 * jamais se partager une entrée.
 */
export interface GeocodingProvider {
  readonly name: string;
  search(
    query: string,
    options?: GeocodingSearchOptions,
  ): Promise<GeocodingResult[]>;
  reverse(
    latitude: number,
    longitude: number,
    options?: GeocodingReverseOptions,
  ): Promise<GeocodingResult | null>;
}
