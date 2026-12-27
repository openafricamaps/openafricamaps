import 'server-only';
import { and, asc, count, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { db } from '@/db/client';
import { place } from '@/db/schema';
import { isOpenAt } from '@/domain/opening-hours';
import type { Bounds, Place, Position } from '@/domain/place';
import { city } from '@/lib/env';
import type { PlaceQuery, PlaceSource } from './place-source';

type Row = typeof place.$inferSelect;

export function rowToPlace(row: Row, distanceMeters: number | null = null): Place {
  return {
    id: row.oamId ?? row.id,
    source: row.oamId ? 'oam' : 'local',
    corrected: row.oamId !== null,
    isDemo: row.isDemo,
    name: row.name,
    category: row.category,
    position: row.location,
    locality: row.localityId ? { id: row.localityId, name: row.localityName ?? '' } : null,
    area: row.areaName,
    street: row.street,
    landmark: row.landmark,
    phone: row.phone,
    website: row.website,
    openingHours: row.openingHours,
    isOpenNow: isOpenAt(row.openingHours, new Date(), city().timeZone),
    distanceMeters,
    osmUrl: null,
    tags: {},
    updatedAt: row.updatedAt.toISOString(),
  };
}

const spot = ({ latitude, longitude }: Position) =>
  sql`ST_SetSRID(ST_MakePoint(${longitude}::float8, ${latitude}::float8), 4326)::geography`;

const inBounds = ([west, south, east, north]: Bounds) =>
  sql`${place.location} && ST_MakeEnvelope(${west}::float8, ${south}::float8, ${east}::float8, ${north}::float8, 4326)`;

function conditions(query: PlaceQuery): SQL | undefined {
  return and(
    eq(place.status, 'published'),
    query.bounds && inBounds(query.bounds),
    query.radiusMeters !== undefined
      ? sql`ST_DWithin(${place.location}::geography, ${spot(query.near)}, ${query.radiusMeters})`
      : undefined,
    query.localityId ? eq(place.localityId, query.localityId) : undefined,
    query.category ? eq(place.category, query.category) : undefined,
    query.text
      ? sql`strpos(unaccent(lower(${place.name})), unaccent(lower(${query.text}))) > 0`
      : undefined,
  );
}

export const localSource: PlaceSource = {
  id: 'local',

  async list(query, cursor) {
    const offset = Number(cursor ?? 0);
    const distance = sql<number>`ST_Distance(${place.location}::geography, ${spot(query.near)})`;
    const rows = await db()
      .select({ row: place, distance })
      .from(place)
      .where(conditions(query))
      .orderBy(asc(distance), asc(place.id))
      .limit(query.limit + 1)
      .offset(offset);
    const places = rows
      .slice(0, query.limit)
      .map(({ row, distance: meters }) => rowToPlace(row, Math.round(meters)))
      .filter((p) => !query.openNow || p.isOpenNow === true);
    return {
      places,
      nextCursor: rows.length > query.limit ? String(offset + query.limit) : null,
    };
  },

  async get(id) {
    const [row] = await db()
      .select()
      .from(place)
      .where(sql`(${place.id} = ${id} or ${place.oamId} = ${id}) and ${place.status} = 'published'`)
      .limit(1);
    return row ? rowToPlace(row) : null;
  },

  async count({ bounds }) {
    const rows = await db()
      .select({ category: place.category, total: count() })
      .from(place)
      .where(and(eq(place.status, 'published'), inBounds(bounds)))
      .groupBy(place.category);
    return Object.fromEntries(rows.map((r) => [r.category, r.total]));
  },

  async replaced(ids) {
    if (ids.length === 0) return new Set();
    const rows = await db()
      .select({ oamId: place.oamId })
      .from(place)
      .where(inArray(place.oamId, ids));
    return new Set(rows.flatMap((r) => (r.oamId ? [r.oamId] : [])));
  },
};
