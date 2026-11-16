/**
 * Un lieu d'OpenStreetMap (feature GeoJSON : `properties` = les tags OSM) vu
 * comme une ligne de `graph.pois`. Pur : aucune base, aucun fichier — c'est ce
 * qui se teste ; la lecture et l'écriture vivent dans `scripts/import-pois.ts`.
 */
export interface OsmPlaceFeature {
  id?: string | number;
  geometry?: { type: string; coordinates?: unknown } | null;
  properties?: Record<string, unknown> | null;
}

export interface PoiRow {
  /** `n123` (nœud), `w456` (chemin), `a789` (aire). */
  id: string;
  name: string;
  /** `pharmacy`, `school`, `marketplace`… */
  category: string;
  /** `amenity=pharmacy` : d'où vient la catégorie, pour comprendre un résultat. */
  osmKey: string;
  address: string | null;
  /** GeoJSON tel quel ; PostGIS en tire un point (`ST_PointOnSurface`). */
  geometry: string;
  tags: Record<string, string>;
}

/**
 * Les clés OSM qui disent « ce qu'est » un lieu, la plus parlante d'abord : un
 * hôtel est `tourism=hotel`, une pharmacie `amenity=pharmacy`. `place=*` n'y est
 * pas : villes et quartiers ont leur propre table (`localities`).
 */
const CATEGORY_KEYS = [
  'amenity',
  'shop',
  'tourism',
  'healthcare',
  'office',
  'leisure',
  'craft',
  'historic',
  'aeroway',
  'railway',
  'public_transport',
  'man_made',
] as const;

/** Valeurs qui décrivent du mobilier ou un détail, jamais une destination. */
const NOT_DESTINATIONS = new Set([
  'bench',
  'waste_basket',
  'waste_disposal',
  'bicycle_parking',
  'parking_space',
  'parking_entrance',
  'shelter',
  'recycling',
  'vending_machine',
  'drinking_water',
  'street_lamp',
  'surveillance',
  'mast',
  'tower',
  'pipeline',
  'manhole',
  'yes',
  'stop_position',
  // Quais et arrêts de bus : des milliers de noms de rues arrêts, qui noieraient
  // les vrais lieux (une gare routière est `station`, elle).
  'platform',
]);

/**
 * Les tags gardés : ce qui sert à chercher (autres noms) ou à montrer (adresse,
 * téléphone, horaires). Le reste d'OSM n'a rien à faire dans un index de recherche.
 */
const KEPT_TAGS = [
  'alt_name',
  'name:fr',
  'name:bm',
  'official_name',
  'short_name',
  'brand',
  'operator',
  'phone',
  'contact:phone',
  'website',
  'contact:website',
  'opening_hours',
  'wikidata',
  'religion',
  'denomination',
  'cuisine',
  'addr:housenumber',
  'addr:street',
  'addr:suburb',
  'addr:city',
] as const;

const asString = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() !== '' ? v.trim() : null;

export function featureToPoi(feature: OsmPlaceFeature): PoiRow | null {
  const props = feature.properties ?? {};
  const name = asString(props.name);
  if (!name || name.length < 2) return null;
  if (!feature.geometry || feature.id === undefined) return null;

  for (const key of CATEGORY_KEYS) {
    const value = asString(props[key]);
    if (!value || NOT_DESTINATIONS.has(value)) continue;

    const tags: Record<string, string> = {};
    for (const tag of KEPT_TAGS) {
      const v = asString(props[tag]);
      if (v) tags[tag] = v;
    }
    return {
      id: String(feature.id),
      name,
      category: value,
      osmKey: `${key}=${value}`,
      address: addressOf(tags),
      geometry: JSON.stringify(feature.geometry),
      tags,
    };
  }
  return null;
}

/** « 12 Rue 14, Hamdallaye » à partir des tags `addr:*`, ou `null`. */
function addressOf(tags: Record<string, string>): string | null {
  const street = [tags['addr:housenumber'], tags['addr:street']]
    .filter(Boolean)
    .join(' ');
  const where = tags['addr:suburb'] ?? tags['addr:city'];
  const parts = [street, where].filter((p) => p && p !== '');
  return parts.length > 0 ? parts.join(', ') : null;
}
