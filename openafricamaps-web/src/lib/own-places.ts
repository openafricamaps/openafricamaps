import type { CustomPlaceInput } from './admin';
import { isLatLng } from './geo';
import { plain } from './nearest';

const COLUMNS: Record<string, keyof CustomPlaceInput> = {
  id: 'externalId', identifiant: 'externalId', nom: 'name', name: 'name', lat: 'latitude', latitude: 'latitude',
  lng: 'longitude', lon: 'longitude', longitude: 'longitude', categorie: 'categorySlug', category: 'categorySlug',
  adresse: 'address', address: 'address', telephone: 'phone', phone: 'phone', site: 'website', website: 'website', horaires: 'openingHours',
};

/** Places of a CSV whose first line names the columns. */
export function placesOf([head = [], ...rows]: string[][]): { places: CustomPlaceInput[]; skipped: number } {
  const keys = head.map((title) => COLUMNS[plain(title)]);
  const places = rows.flatMap((cells) => {
    const row: Partial<Record<keyof CustomPlaceInput, string>> = {};
    keys.forEach((key, i) => {
      if (key && cells[i]) row[key] = cells[i];
    });
    const { name, latitude: lat, longitude: lng, externalId, ...rest } = row;
    const [latitude, longitude] = [lat, lng].map((text) => Number((text ?? 'x').replace(',', '.')));
    if (!name || !isLatLng(latitude, longitude)) return [];
    // Without an id, the same line always gives the same place: importing twice adds nothing.
    const fallback = `${plain(name).replace(/[^a-z0-9]+/g, '-')}-${latitude.toFixed(5)}-${longitude.toFixed(5)}`;
    return [{ ...rest, name, latitude, longitude, externalId: (externalId ?? fallback).slice(0, 128) }];
  });
  return { places, skipped: rows.length - places.length };
}
