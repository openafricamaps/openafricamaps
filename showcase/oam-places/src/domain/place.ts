export interface Position {
  latitude: number;
  longitude: number;
}

/** `[ouest, sud, est, nord]`, comme dans OpenAfricaMaps. */
export type Bounds = [number, number, number, number];

export type SourceId = 'oam' | 'local';

export interface Place {
  id: string;
  source: SourceId;
  /** Lieu d'OpenAfricaMaps dont le guide a accepté une correction. */
  corrected: boolean;
  isDemo: boolean;
  name: string;
  category: string | null;
  position: Position;
  locality: { id: string; name: string } | null;
  area: string | null;
  street: string | null;
  /** Repère donné par une personne : « en face de la mairie ». */
  landmark: string | null;
  phone: string | null;
  website: string | null;
  /** Écriture d'OpenStreetMap : « Mo-Sa 08:00-18:00 ». */
  openingHours: string | null;
  /** Null : horaires inconnus, ce qui ne veut pas dire fermé. */
  isOpenNow: boolean | null;
  distanceMeters: number | null;
  osmUrl: string | null;
  /** Étiquettes d'OpenStreetMap utiles à la fiche. */
  tags: Record<string, string>;
  updatedAt: string;
}

export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function placePath(place: { id: string; name: string }): string {
  const slug = slugify(place.name);
  return `/lieu/${encodeURIComponent(place.id)}${slug ? `/${slug}` : ''}`;
}

const EARTH_RADIUS = 6_371_008.8;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

export function distanceBetween(a: Position, b: Position): number {
  const dLat = radians(b.latitude - a.latitude);
  const dLng = radians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function centerOf([west, south, east, north]: Bounds): Position {
  return { latitude: (south + north) / 2, longitude: (west + east) / 2 };
}
