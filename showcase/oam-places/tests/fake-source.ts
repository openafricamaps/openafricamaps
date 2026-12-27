import type { Place, SourceId } from '@/domain/place';
import { SourceUnavailable, type PlaceSource } from '@/sources/place-source';

export function makePlace(change: Partial<Place> & { id: string }): Place {
  return {
    source: 'oam',
    corrected: false,
    isDemo: false,
    name: change.id,
    category: 'pharmacie',
    position: { latitude: 12.63, longitude: -8 },
    locality: { id: 'q1', name: 'Bolibana' },
    area: null,
    street: null,
    landmark: null,
    phone: null,
    website: null,
    openingHours: null,
    isOpenNow: null,
    distanceMeters: null,
    osmUrl: null,
    tags: {},
    updatedAt: '2026-01-01T00:00:00Z',
    ...change,
  };
}

/** Une source en mémoire, paginée, que l'on peut couper. */
export function fakeSource(id: SourceId, places: Place[], options: { pageSize?: number; replaces?: string[] } = {}) {
  const { pageSize = 100, replaces = [] } = options;
  const state = { down: false, calls: 0 };
  const check = () => {
    state.calls += 1;
    if (state.down) throw new SourceUnavailable(id, 'coupée');
  };
  const source: PlaceSource = {
    id,
    async list(query, cursor) {
      check();
      const from = Number(cursor ?? 0);
      const all = places.filter((p) => !query.category || p.category === query.category);
      const page = all.slice(from, from + pageSize);
      return {
        places: query.openNow ? page.filter((p) => p.isOpenNow) : page,
        nextCursor: from + pageSize < all.length ? String(from + pageSize) : null,
      };
    },
    async get(placeId) {
      check();
      return places.find((p) => p.id === placeId) ?? null;
    },
    async count() {
      check();
      const counts: Record<string, number> = {};
      for (const { category } of places) if (category) counts[category] = (counts[category] ?? 0) + 1;
      return counts;
    },
    ...(replaces.length > 0 && { replaced: async (ids) => new Set(ids.filter((i) => replaces.includes(i))) }),
  };
  return { source, state };
}
