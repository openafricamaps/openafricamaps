import { chosenTag } from '../../settings/runtime-settings';
import type {
  GeocodingReverseOptions,
  GeocodingSearchOptions,
} from './geocoding.types';

/**
 * Clé de cache. La requête normalisée et tout ce qui change la réponse.
 * Le biais est arrondi à ~1 km (2 décimales) : deux appelants du même
 * quartier partagent alors leur résultat.
 */
export function geocodingSearchKey(
  query: string,
  options: GeocodingSearchOptions,
): string {
  const bias = options.bias
    ? `${options.bias.latitude.toFixed(2)},${options.bias.longitude.toFixed(2)}`
    : '-';
  const countries =
    options.countryCodes === null
      ? '*'
      : (options.countryCodes ?? []).join(',') || '-';
  return [
    'oam:public:geocode:search',
    query.toLowerCase(),
    options.limit ?? `-${chosenTag('GEOCODING_LIMIT')}`,
    countries,
    bias,
    options.language ?? '-',
  ].join(':');
}

/** Coordonnées arrondies à ~100 m : deux relevés GPS d'un même endroit se partagent. */
export function geocodingReverseKey(
  latitude: number,
  longitude: number,
  options: GeocodingReverseOptions,
): string {
  return [
    'oam:public:geocode:reverse',
    latitude.toFixed(3),
    longitude.toFixed(3),
    options.zoom ?? '-',
    options.language ?? '-',
  ].join(':');
}
