import type { CustomPlaceInput } from './admin';
import { isLatLng } from './geo';
import { tagsFromWords } from './marks';
import { plain } from './nearest';

type Column = Exclude<keyof CustomPlaceInput, 'tags'> | 'group' | 'color' | 'icon';
const COLUMNS: Record<string, Column> = {
  id: 'externalId', identifiant: 'externalId', nom: 'name', name: 'name', lat: 'latitude', latitude: 'latitude',
  lng: 'longitude', lon: 'longitude', longitude: 'longitude', categorie: 'categorySlug', category: 'categorySlug',
  adresse: 'address', address: 'address', telephone: 'phone', phone: 'phone', site: 'website', website: 'website', horaires: 'openingHours', hours: 'openingHours',
  'opening hours': 'openingHours',
  groupe: 'group', group: 'group', couleur: 'color', icone: 'icon', color: 'color', colour: 'color', icon: 'icon',
};

/** Places of a CSV whose first line names the columns. */
export function placesOf([head = [], ...rows]: string[][]): { places: CustomPlaceInput[]; skipped: number } {
  const keys = head.map((title) => COLUMNS[plain(title)]);
  const places = rows.flatMap((cells) => {
    const row: Partial<Record<Column, string>> = {};
    keys.forEach((key, i) => {
      if (key && cells[i]) row[key] = cells[i];
    });
    const { name, latitude: lat, longitude: lng, externalId, group, color, icon, ...rest } = row;
    const [latitude, longitude] = [lat, lng].map((text) => Number((text ?? 'x').replace(',', '.')));
    if (!name || !isLatLng(latitude, longitude)) return [];
    // Without an id, the same line always gives the same place: importing twice adds nothing.
    const fallback = `${plain(name).replace(/[^a-z0-9]+/g, '-')}-${latitude.toFixed(5)}-${longitude.toFixed(5)}`;
    const tags = tagsFromWords({ group, color, icon });
    return [{ ...rest, ...(Object.keys(tags).length ? { tags } : {}), name, latitude, longitude, externalId: (externalId ?? fallback).slice(0, 128) }];
  });
  return { places, skipped: rows.length - places.length };
}
