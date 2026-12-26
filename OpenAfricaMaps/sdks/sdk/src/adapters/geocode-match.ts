import type { GeocodeResultItem, LatLng } from '../types';

export type LocatedMatch = GeocodeResultItem & { location: LatLng };

/** Google and Mapbox results always have a position; ours may not. */
export function locatedMatches(items: GeocodeResultItem[]): LocatedMatch[] {
  return items.filter((item): item is LocatedMatch => item.location !== null);
}

/** "pt-BR" → "pt": the API names languages without their region. */
export function baseLanguage(tag: string | undefined): string | undefined {
  return tag?.split(/[-_]/)[0].toLowerCase() || undefined;
}
