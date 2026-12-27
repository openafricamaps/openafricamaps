import 'server-only';
import type { Place, SourceId } from '@/domain/place';
import { localSource } from './local-source';
import { oamSource } from './oam-source';
import {
  SourceUnavailable,
  type CountQuery,
  type PlaceQuery,
  type PlaceSource,
} from './place-source';

export type SourceState = 'ok' | 'unavailable';

export interface DirectoryPage {
  places: Place[];
  nextCursor: string | null;
  sources: Record<SourceId, SourceState>;
}

export interface DirectoryQuery extends Omit<PlaceQuery, 'category'> {
  /** Aucune : toutes. */
  categories?: readonly string[];
}

/** Où en est la lecture d'un flux ; `done` quand il n'a plus rien. */
interface StreamState {
  cursor?: string;
  done?: boolean;
}

interface MergeState {
  /** Distance déjà servie : les lieux plus proches ont été montrés. */
  from: number;
  /** Lieux servis exactement à cette distance. */
  seen: string[];
  streams: StreamState[];
}

const encode = (state: MergeState) => Buffer.from(JSON.stringify(state)).toString('base64url');

function decode(cursor: string, streams: number): MergeState {
  const state = JSON.parse(Buffer.from(cursor, 'base64url').toString()) as MergeState;
  if (!Array.isArray(state.streams) || state.streams.length !== streams) {
    throw new RangeError('Curseur illisible');
  }
  return state;
}

const OPEN_ENOUGH = 12;
const MAX_ROUNDS = 5;

/**
 * Réunit les sources en une seule liste, du plus proche au plus loin.
 *
 * Chaque source, et chaque catégorie d'une rubrique, est un flux trié par
 * distance. On ne sert les lieux que jusqu'à la fin du flux le moins avancé :
 * au-delà, ce flux pourrait en avoir un plus proche. Un flux dont la page
 * dépasse cette limite garde son curseur et sera relu.
 */
export function createDirectory(sources: readonly PlaceSource[]) {
  async function list(query: DirectoryQuery, cursor?: string): Promise<DirectoryPage> {
    const { categories = [], ...common } = query;
    const streams = sources.flatMap((source) =>
      (categories.length > 0 ? categories : [undefined]).map((category) => ({ source, category })),
    );
    const before: MergeState = cursor
      ? decode(cursor, streams.length)
      : { from: 0, seen: [], streams: streams.map(() => ({})) };
    const states: Record<string, SourceState> = Object.fromEntries(
      sources.map((s) => [s.id, 'ok'] as const),
    );

    const pages = await Promise.all(
      streams.map(async ({ source, category }, i) => {
        const state = before.streams[i]!;
        if (state.done) return null;
        try {
          return await source.list({ ...common, category }, state.cursor);
        } catch (error) {
          if (!(error instanceof SourceUnavailable)) throw error;
          states[source.id] = 'unavailable';
          return null;
        }
      }),
    );

    const last = (places: Place[]) => places.at(-1)?.distanceMeters ?? 0;
    const horizon = Math.min(
      ...pages.map((page) => (page?.nextCursor ? last(page.places) : Infinity)),
    );
    const inReach = (place: Place) => (place.distanceMeters ?? 0) <= horizon;

    const seen = new Set(before.seen);
    const hidden = await replacedIds(pages.flatMap((page) => page?.places ?? []));
    const places = pages
      .flatMap((page) => page?.places ?? [])
      .filter((place) => inReach(place))
      .filter((place) => (place.distanceMeters ?? 0) >= before.from && !seen.has(place.id))
      .filter((place) => !(place.source === 'oam' && !place.corrected && hidden.has(place.id)))
      .sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0) || (a.id < b.id ? -1 : 1));

    const next = pages.map((page, i): StreamState => {
      const state = before.streams[i]!;
      if (!page) return state.done ? state : { ...state, done: true };
      if (!page.places.every(inReach)) return state;
      return page.nextCursor ? { cursor: page.nextCursor } : { done: true };
    });
    const finished = next.every((state) => state.done);
    const from = Number.isFinite(horizon) ? Math.max(horizon, before.from) : before.from;
    const edge = places.filter((p) => p.distanceMeters === from).map((p) => p.id);
    return {
      places,
      nextCursor: finished
        ? null
        : encode({
            from,
            seen: from === before.from ? [...before.seen, ...edge] : edge,
            streams: next,
          }),
      sources: states as Record<SourceId, SourceState>,
    };
  }

  /**
   * Avance jusqu'à avoir de quoi montrer. Une page peut être vide (tous ses
   * lieux sont écartés), ou presque : `openNow` filtre page par page.
   */
  async function listSome(query: DirectoryQuery, cursor?: string): Promise<DirectoryPage> {
    const enough = query.openNow ? OPEN_ENOUGH : 1;
    let page = await list(query, cursor);
    const places = [...page.places];
    const states = { ...page.sources };
    for (let round = 0; round < MAX_ROUNDS && places.length < enough && page.nextCursor; round += 1) {
      page = await list(query, page.nextCursor);
      places.push(...page.places);
      for (const { id } of sources) if (page.sources[id] !== 'ok') states[id] = page.sources[id];
    }
    return { places, nextCursor: page.nextCursor, sources: states };
  }

  /** Lieux qu'une autre source a corrigés ou retirés. */
  async function replacedIds(places: Place[]): Promise<Set<string>> {
    const ids = [...new Set(places.filter((p) => !p.corrected).map((p) => p.id))];
    const sets = await Promise.all(sources.map((source) => source.replaced?.(ids) ?? new Set<string>()));
    return new Set(sets.flatMap((set) => [...set]));
  }

  /** La version corrigée d'abord ; `hidden` pour un lieu retiré du guide. */
  async function get(id: string): Promise<Place | 'hidden' | null> {
    for (const source of sources) {
      const place = await source.get(id);
      if (!place) continue;
      if (!place.corrected && (await replacedIds([place])).has(id)) return 'hidden';
      return place;
    }
    return null;
  }

  async function count(query: CountQuery): Promise<Record<string, number>> {
    const totals = await Promise.all(sources.map((source) => source.count(query)));
    const sum: Record<string, number> = {};
    for (const total of totals) {
      for (const [slug, n] of Object.entries(total)) sum[slug] = (sum[slug] ?? 0) + n;
    }
    return sum;
  }

  return { list: listSome, get, count };
}

/** La base d'abord : ses corrections passent avant l'original. */
export const directory = createDirectory([localSource, oamSource]);
