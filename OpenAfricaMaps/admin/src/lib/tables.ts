import type { Category, CustomPlaceInput } from './api';
import { plain } from './format';
import { tr } from './i18n';
import { categoryLabel } from './labels';
import { tagsFromWords } from './marks';

/** Reads a CSV or a pasted table; finds the separator by itself. */
export function parseTable(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '');
  const firstLine = source.split(/\r?\n/, 1)[0] ?? '';
  const separator = [';', '\t', ','].find((s) => firstLine.includes(s)) ?? ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === '') quoted = true;
    else if (char === separator) {
      row.push(cell.trim());
      cell = '';
    } else if (char === '\n') {
      rows.push([...row, cell.trim()]);
      row = [];
      cell = '';
    } else if (char !== '\r') cell += char;
  }
  if (cell || row.length) rows.push([...row, cell.trim()]);
  return rows.filter((cells) => cells.some(Boolean));
}

const isPosition = (latitude: number, longitude: number) => Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;

/** Reads `12.65, -8.0`, as copied from most maps; `null` when it is not a position. */
export function positionOf(text: string): { latitude: number; longitude: number } | null {
  const found = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(text);
  if (!found) return null;
  const [latitude, longitude] = [Number(found[1]), Number(found[2])];
  return isPosition(latitude, longitude) ? { latitude, longitude } : null;
}

type Column = Exclude<keyof CustomPlaceInput, 'tags'> | 'group' | 'color' | 'icon';
const COLUMNS: Record<string, Column> = {
  id: 'externalId',
  identifiant: 'externalId',
  nom: 'name',
  name: 'name',
  lat: 'latitude',
  latitude: 'latitude',
  lng: 'longitude',
  lon: 'longitude',
  longitude: 'longitude',
  categorie: 'categorySlug',
  category: 'categorySlug',
  adresse: 'address',
  address: 'address',
  telephone: 'phone',
  phone: 'phone',
  site: 'website',
  website: 'website',
  horaires: 'openingHours',
  hours: 'openingHours',
  'opening hours': 'openingHours',
  groupe: 'group',
  group: 'group',
  couleur: 'color',
  color: 'color',
  colour: 'color',
  icone: 'icon',
  icon: 'icon',
};
/** The first line of a file of places. */
export const PLACE_COLUMNS = tr(
  'name;latitude;longitude;category;address;phone;website;hours;id;group;color;icon',
  'nom;latitude;longitude;categorie;adresse;telephone;site;horaires;id;groupe;couleur;icone',
);

/** Places of a table whose first line names the columns; an unknown category is left out. */
export function placesOf(
  [head = [], ...rows]: string[][],
  categories: Category[],
): { places: CustomPlaceInput[]; skipped: number } {
  const keys = head.map((title) => COLUMNS[plain(title)]);
  const slugOf = (text = '') =>
    categories.find(({ slug, name }) =>
      [slug, name, categoryLabel(slug)].some((known) => plain(known) === plain(text)),
    )?.slug;
  const places = rows.flatMap((cells) => {
    const row: Partial<Record<Column, string>> = {};
    keys.forEach((key, i) => {
      if (key && cells[i]) row[key] = cells[i];
    });
    const { name, latitude: lat, longitude: lng, externalId, group, color, icon, categorySlug, ...rest } = row;
    const [latitude, longitude] = [lat, lng].map((text) => Number((text ?? 'x').replace(',', '.')));
    if (!name || !isPosition(latitude, longitude)) return [];
    // Without an id, the same line always gives the same place: importing twice adds nothing.
    const fallback = `${plain(name).replace(/[^a-z0-9]+/g, '-')}-${latitude.toFixed(5)}-${longitude.toFixed(5)}`;
    const tags = tagsFromWords({ group, color, icon });
    return [
      {
        ...rest,
        ...(slugOf(categorySlug) ? { categorySlug: slugOf(categorySlug) } : {}),
        ...(Object.keys(tags).length ? { tags } : {}),
        name,
        latitude,
        longitude,
        externalId: (externalId ?? fallback).slice(0, 128),
      },
    ];
  });
  return { places, skipped: rows.length - places.length };
}

export function download(name: string, content: string): void {
  const url = URL.createObjectURL(new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
