import 'server-only';
import type { TransportMode } from '@openafricamaps/sdk';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { place as placeTable } from '@/db/schema';
import { ALL_SECTIONS } from '@/domain/categories';
import { distanceBetween, slugify, type Place, type Position } from '@/domain/place';
import { city } from '@/lib/env';
import { directory } from '@/sources/directory';
import { SourceUnavailable } from '@/sources/place-source';
import { askOam, remember } from './oam';

/** Environ onze mètres : assez pour garder une réponse en mémoire. */
const rounded = ({ latitude, longitude }: Position) =>
  `${latitude.toFixed(4)},${longitude.toFixed(4)}`;

// ── Recherche ───────────────────────────────────────────────────────────────

export type Suggestion =
  | { kind: 'section'; id: string; name: string }
  | { kind: 'place'; id: string; name: string; detail: string | null; position: Position }
  | { kind: 'area'; id: string; name: string; detail: string | null; position: Position }
  | { kind: 'address'; id: string; name: string; detail: string | null; position: Position };

export interface Suggestions {
  items: Suggestion[];
  /** Faux quand OpenAfricaMaps n'a pas répondu : la liste est incomplète. */
  complete: boolean;
}

export async function suggest(text: string, near: Position): Promise<Suggestions> {
  const query = text.trim().replace(/\s+/g, ' ');
  const needle = slugify(query);
  if (!needle) return { items: [], complete: true };

  const sections: Suggestion[] = ALL_SECTIONS.filter((s) =>
    ` ${slugify(s.name).replaceAll('-', ' ')}`.includes(` ${needle.replaceAll('-', ' ')}`),
  )
    .slice(0, 3)
    .map((s) => ({ kind: 'section', id: s.slug, name: s.name }));

  const [local, remote] = await Promise.all([localPlaces(query), remoteSuggestions(query, near)]);
  const items = [...sections, ...local, ...(remote ?? [])];
  const seen = new Set<string>();
  return {
    items: items.filter((item) => {
      const key = `${item.kind}:${item.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }),
    complete: remote !== null,
  };
}

async function localPlaces(query: string): Promise<Suggestion[]> {
  if (query.length < 2) return [];
  const rows = await db()
    .select()
    .from(placeTable)
    .where(
      and(
        eq(placeTable.status, 'published'),
        sql`strpos(unaccent(lower(${placeTable.name})), unaccent(lower(${query}))) > 0`,
      ),
    )
    .limit(4);
  return rows.map((row) => ({
    kind: 'place',
    id: row.oamId ?? row.id,
    name: row.name,
    detail: row.localityName,
    position: row.location,
  }));
}

async function remoteSuggestions(query: string, near: Position): Promise<Suggestion[] | null> {
  // Le service rend une liste vide en dessous de trois caractères.
  if (query.length < 3) return [];
  const { center, radiusMeters, country, name: cityName } = city();
  try {
    const { data } = await remember(`suggest:${slugify(query)}:${rounded(center)}`, 10 * 60_000, () =>
      askOam((oam) => oam.autocomplete({ q: query, country, at: near, limit: 20, lang: 'fr' })),
    );
    return data
      .flatMap((item): Suggestion[] => {
        // Le même nom de village existe dans tout le pays : on garde la ville.
        if (!item.location || !item.id) return [];
        if (distanceBetween(item.location, center) > radiusMeters * 1.3) return [];
        const base = { name: item.name, position: item.location };
        if (item.id.startsWith('place:')) {
          const detail = [item.address?.suburb ?? item.address?.neighbourhood, item.address?.city]
            .filter(Boolean)
            .join(', ');
          return [{ ...base, kind: 'place', id: item.id.slice('place:'.length), detail: detail || null }];
        }
        if (item.type === 'locality') {
          return [{ ...base, kind: 'area', id: item.id, detail: `Quartier de ${cityName}` }];
        }
        const detail = item.displayName?.replace(`${item.name}, `, '');
        return [{ ...base, kind: 'address', id: item.id, detail: detail ?? null }];
      })
      .slice(0, 8);
  } catch (error) {
    if (error instanceof SourceUnavailable) return null;
    throw error;
  }
}

// ── Adresse d'un point ──────────────────────────────────────────────────────

export interface SpokenAddress {
  /** « À 40 m au nord de Pharmacie X, Bolibana, Bamako ». */
  human: string;
  street: string | null;
  locality: { id: string; name: string } | null;
  area: string | null;
  plusCode: { global: string; local: string };
  country: string;
}

export async function addressOf(position: Position): Promise<SpokenAddress> {
  return remember(`reverse:${position.latitude.toFixed(5)},${position.longitude.toFixed(5)}`, 3600_000, async () => {
    const { data } = await askOam((oam) => oam.reverse(position, { detail: 'address', lang: 'fr' }));
    return {
      human: data.humanAddress,
      street: data.address?.road ?? null,
      locality: data.locality ? { id: data.locality.id, name: data.locality.name } : null,
      area: data.breadcrumb.at(-1)?.name ?? null,
      plusCode: data.plusCode,
      country: data.country.code,
    };
  });
}

// ── Itinéraire ──────────────────────────────────────────────────────────────

export const MODE_NAMES = { motorcycle: 'Moto', driving: 'Voiture' } as const;
export type GuideMode = keyof typeof MODE_NAMES;

/** Les modes du guide que le serveur sait vraiment calculer. */
export async function travelModes(): Promise<GuideMode[]> {
  const { data } = await remember('capabilities', 3600_000, () => askOam((oam) => oam.capabilities()));
  return (Object.keys(MODE_NAMES) as GuideMode[]).filter((mode) =>
    (data.modes ?? ['driving']).includes(mode as TransportMode),
  );
}

export interface GuideRoute {
  distanceMeters: number;
  durationSeconds: number;
  geometry: { type: 'LineString'; coordinates: [number, number][] };
  /** Mode réellement calculé, s'il n'est pas celui demandé. */
  usedInstead: string | null;
}

export async function routeBetween(from: Position, to: Position, mode: GuideMode): Promise<GuideRoute | null> {
  const answer = await askOam((oam) => oam.directions({ from, to, mode }));
  const route = answer.data.routes[0];
  if (!route) return null;
  return {
    distanceMeters: route.distanceMeters,
    durationSeconds: route.durationSeconds,
    geometry: route.geometry,
    usedInstead: answer.meta.modeFallback?.used ?? null,
  };
}

// ── Doublons ────────────────────────────────────────────────────────────────

/** Mots qui disent le genre du lieu, pas son nom. */
const COMMON_WORDS = new Set(
  'de du des la le les et au aux chez pharmacie restaurant hotel station service banque agence boutique magasin alimentation marche ecole lycee centre sante clinique hopital cabinet mosquee garage salon coiffure mali bamako'.split(' '),
);

function telling(name: string): Set<string> {
  const all = slugify(name).split('-').filter(Boolean);
  const own = all.filter((word) => !COMMON_WORDS.has(word));
  return new Set(own.length > 0 ? own : all);
}

/** Part des mots propres au nom qui sont communs, de 0 à 1. */
export function likeness(a: string, b: string): number {
  const left = telling(a);
  const right = telling(b);
  if (left.size === 0 || right.size === 0) return 0;
  const common = [...left].filter((word) => right.has(word)).length;
  return common / Math.min(left.size, right.size);
}

export const DUPLICATE_RADIUS = 150;

/**
 * Lieux à moins de 150 m qui ressemblent à celui que l'on ajoute : même nom ou
 * presque, ou même catégorie à moins de 25 m.
 */
export async function lookAlikes(
  name: string,
  category: string | null,
  position: Position,
): Promise<{ places: Place[]; complete: boolean }> {
  const page = await directory.list({ near: position, radiusMeters: DUPLICATE_RADIUS, limit: 100 });
  const places = page.places
    .map((place) => ({
      place,
      score:
        likeness(name, place.name) +
        (place.category === category && (place.distanceMeters ?? Infinity) <= 25 ? 0.5 : 0),
    }))
    .filter(({ score }) => score >= 0.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map(({ place }) => place);
  return { places, complete: page.sources.oam === 'ok' };
}
