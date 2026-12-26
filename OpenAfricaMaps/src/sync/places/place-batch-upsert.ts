import { Prisma } from '@prisma/client';
import { type SyncDb } from '../sync-db';
import type { ResolvedGeo } from './place-geo-batch';
import type { PreparedPlace } from './prepared-place';

/**
 * Writes a whole batch of places in one statement.
 *
 * OpenStreetMap is the only source, so a re-import simply overwrites every
 * column. The id is the OSM identity, which makes the upsert idempotent: the
 * same extract imported twice yields the same rows.
 *
 * Only places inside the country's boundary are written (when the boundary
 * is known): extracts overlap their neighbours, and some are shared by two
 * countries (Senegal and The Gambia).
 *
 * Returns how many rows were inserted, updated and left out.
 */
export type PlaceDataSource = 'OSM' | 'OVERTURE' | 'CUSTOM';

export async function upsertPlaceBatch(
  db: SyncDb,
  params: {
    places: PreparedPlace[];
    /** Administrative attachment by index, from `resolveGeoBatch`. */
    geo: ResolvedGeo[];
    /** Category id by index. */
    categoryIds: Array<string | null>;
    countryId: string;
    syncedAt: Date;
    source?: PlaceDataSource;
  },
): Promise<{ inserted: number; updated: number; outside: number }> {
  const { places } = params;
  const source: PlaceDataSource = params.source ?? 'OSM';
  if (places.length === 0) return { inserted: 0, updated: 0, outside: 0 };

  const rows = Prisma.join(
    places.map((place, i) => {
      const geo = params.geo[i] ?? { adminAreaId: null, localityId: null };
      const point = Prisma.sql`ST_SetSRID(ST_MakePoint(${place.longitude}, ${place.latitude}), 4326)::geography`;
      const resolution = geo.adminAreaId ? 'AREA_ONLY' : 'NEAREST';
      return Prisma.sql`(
        ${place.id}::text, ${source}::text, ${place.name}::text, lower(immutable_unaccent(${place.name}::text)),
        ${params.categoryIds[i] ?? null}::text, ${place.osmKey}::text, ${point},
        ${place.latitude}::float8, ${place.longitude}::float8,
        ${place.address}::text, ${place.phone}::text, ${place.website}::text,
        ${place.openingHours}::text, ${JSON.stringify(place.tags)}::jsonb,
        ${params.countryId}::text, ${geo.adminAreaId}::text, ${geo.localityId}::text,
        ${resolution}::"GeoResolutionSource", ${params.syncedAt}::timestamp(3)
      )`;
    }),
  );

  const written = await db.$queryRaw<Array<{ inserted: boolean }>>`
    INSERT INTO places (
      id, source, name, "nameNormalized", "categoryId", "osmKey", location, latitude, longitude,
      address, phone, website, "openingHours", tags,
      "countryId", "adminAreaId", "localityId", "geoResolutionSource", "syncedAt"
    )
    SELECT v.*
      FROM (VALUES ${rows}) AS v(
        id, source, name, "nameNormalized", "categoryId", "osmKey", location, latitude, longitude,
        address, phone, website, "openingHours", tags,
        "countryId", "adminAreaId", "localityId", "geoResolutionSource", "syncedAt"
      )
      JOIN countries c ON c.id = v."countryId"
     WHERE c.boundary IS NULL
        OR v."adminAreaId" IS NOT NULL
        OR (c.bbox IS NOT NULL AND c.bbox && v.location::geometry AND ST_Covers(c.boundary, v.location::geometry))
        OR (c.bbox IS NULL AND ST_Covers(c.boundary, v.location::geometry))
    ON CONFLICT (id) DO UPDATE SET
      source = EXCLUDED.source,
      name = EXCLUDED.name,
      "nameNormalized" = EXCLUDED."nameNormalized",
      "categoryId" = EXCLUDED."categoryId",
      "osmKey" = EXCLUDED."osmKey",
      location = EXCLUDED.location,
      latitude = EXCLUDED.latitude,
      longitude = EXCLUDED.longitude,
      address = EXCLUDED.address,
      phone = EXCLUDED.phone,
      website = EXCLUDED.website,
      "openingHours" = EXCLUDED."openingHours",
      tags = EXCLUDED.tags,
      "countryId" = EXCLUDED."countryId",
      "adminAreaId" = EXCLUDED."adminAreaId",
      "localityId" = EXCLUDED."localityId",
      "geoResolutionSource" = EXCLUDED."geoResolutionSource",
      "syncedAt" = EXCLUDED."syncedAt"
    RETURNING (xmax = 0) AS inserted
  `;

  const inserted = written.filter((row) => row.inserted).length;
  return {
    inserted,
    updated: written.length - inserted,
    outside: places.length - written.length,
  };
}

/**
 * Deletes the places of a country from a given source that the last full
 * import did not write, preserving CUSTOM / OVERTURE rows across OSM syncs.
 */
export async function deleteStalePlaces(
  db: SyncDb,
  countryId: string,
  runStartedAt: Date,
  source: PlaceDataSource = 'OSM',
): Promise<number> {
  return db.$executeRaw`
    DELETE FROM places
    WHERE "countryId" = ${countryId}
      AND source = ${source}
      AND "syncedAt" < ${runStartedAt}
  `;
}
