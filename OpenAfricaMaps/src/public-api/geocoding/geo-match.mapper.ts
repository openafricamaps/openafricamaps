import type { GeocodingResult } from './geocoding.types';
import type { GeoMatch } from './geo-match.types';

/** Adresse du moteur externe vers la forme commune. */
export function toAddressMatch(result: GeocodingResult): GeoMatch {
  // Le premier segment de `display_name` est le nom du lieu ; le reste le
  // situe. Les séparer évite d'imposer une chaîne de 90 caractères à toute
  // interface qui affiche une liste.
  const name =
    result.displayName.split(',')[0]?.trim() ||
    result.displayName ||
    'Sans nom';

  return {
    source: 'osm',
    // Le type fin est plus parlant que la famille : « pharmacy » plutôt
    // qu'« amenity », « city » plutôt que « place ».
    type: result.type ?? result.category ?? 'place',
    id: result.providerId ?? null,
    name,
    displayName: result.displayName,
    countryCode: result.address?.countryCode ?? null,
    location: { latitude: result.latitude, longitude: result.longitude },
    // Le moteur ne renvoie pas de score comparable au nôtre : mentir avec un
    // nombre inventé serait pire que l'absence.
    confidence: null,
    address: result.address,
  };
}
