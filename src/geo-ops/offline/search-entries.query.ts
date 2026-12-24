import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import type { SearchEntry } from './search-database';

/** Rows held in memory at a time. */
const BATCH_SIZE = 2_000;
/** A whole-country pack takes minutes, far beyond Prisma's 5 s default. */
const TRANSACTION_TIMEOUT_MS = 60 * 60_000;

type Bbox = [number, number, number, number];

/**
 * Reads the localities, streets and places of the READY countries inside
 * `bbox`, batch by batch. A server-side cursor keeps memory flat, and the
 * single read-only snapshot keeps the three lists consistent if an import
 * finishes meanwhile.
 */
export async function readSearchEntries(
  prisma: PrismaService,
  bbox: Bbox,
  onBatch: (batch: SearchEntry[]) => void,
): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      for (const query of [localities(bbox), streets(bbox), places(bbox)]) {
        await tx.$executeRaw`DECLARE search_entries NO SCROLL CURSOR FOR ${query}`;
        for (;;) {
          const batch = await tx.$queryRaw<SearchEntry[]>(
            Prisma.sql`FETCH ${Prisma.raw(String(BATCH_SIZE))} FROM search_entries`,
          );
          if (batch.length > 0) onBatch(batch);
          if (batch.length < BATCH_SIZE) break;
        }
        await tx.$executeRaw`CLOSE search_entries`;
      }
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      maxWait: 30_000,
      timeout: TRANSACTION_TIMEOUT_MS,
    },
  );
}

// Points are compared by coordinates, not with a geography `&&`: the edges of a
// geography envelope are great circles and would lose points along the sides of
// a wide pack.

function localities([west, south, east, north]: Bbox): Prisma.Sql {
  return Prisma.sql`
    SELECT 'locality' AS "kind", l.id AS "sourceId", l.name AS "name",
           alias.names AS "aliases",
           alias.normalized || l."nameNormalized" AS "normalizedNames",
           lower(l.kind::text) AS "category", NULL::text AS "osmTag",
           a.name AS "area", c.code AS "countryCode",
           NULL::text AS "address", NULL::text AS "phone",
           NULL::text AS "openingHours",
           p.lat AS "lat", p.lng AS "lng",
           p.lng AS "west", p.lat AS "south", p.lng AS "east", p.lat AS "north"
      FROM localities l
      JOIN countries c ON c.id = l."countryId" AND c.status = 'READY'
      LEFT JOIN admin_area a ON a.id = l."adminAreaId"
     CROSS JOIN LATERAL (
       SELECT ST_Y(l.center::geometry) AS lat, ST_X(l.center::geometry) AS lng
     ) p
     CROSS JOIN LATERAL (
       SELECT coalesce(array_agg(DISTINCT g.name), '{}') AS names,
              coalesce(array_agg(DISTINCT g."nameNormalized"), '{}') AS normalized
         FROM geo_names g
        WHERE g."entityType" = 'LOCALITY' AND g."entityId" = l.id
          AND g.name <> l.name
     ) alias
     WHERE l."isActive"
       AND p.lat BETWEEN ${south}::float8 AND ${north}::float8
       AND p.lng BETWEEN ${west}::float8 AND ${east}::float8`;
}

/** One row per OSM way; its point is on the part of the way inside the pack. */
function streets([west, south, east, north]: Bbox): Prisma.Sql {
  return Prisma.sql`
    SELECT 'street' AS "kind", s.id AS "sourceId", s.name AS "name",
           '{}'::text[] AS "aliases",
           ARRAY[s."nameNormalized"] AS "normalizedNames",
           s."roadClass" AS "category", NULL::text AS "osmTag",
           NULL::text AS "area", c.code AS "countryCode",
           NULL::text AS "address", NULL::text AS "phone",
           NULL::text AS "openingHours",
           ST_Y(inside.pt) AS "lat", ST_X(inside.pt) AS "lng",
           ST_XMin(clip.geom) AS "west", ST_YMin(clip.geom) AS "south",
           ST_XMax(clip.geom) AS "east", ST_YMax(clip.geom) AS "north"
      FROM streets s
      JOIN countries c ON c.id = s."countryId" AND c.status = 'READY'
     CROSS JOIN ST_MakeEnvelope(${west}::float8, ${south}::float8,
                                ${east}::float8, ${north}::float8, 4326) AS pack
     CROSS JOIN LATERAL (SELECT ST_Intersection(s.geom, pack) AS geom) clip
     CROSS JOIN LATERAL (
       SELECT ST_LineInterpolatePoint(d.geom, 0.5) AS pt
         FROM ST_Dump(clip.geom) d
        WHERE ST_Dimension(d.geom) = 1
        ORDER BY ST_Length(d.geom) DESC
        LIMIT 1
     ) inside
     WHERE s.geom && pack`;
}

function places([west, south, east, north]: Bbox): Prisma.Sql {
  return Prisma.sql`
    SELECT 'place' AS "kind", p.id AS "sourceId", p.name AS "name",
           '{}'::text[] AS "aliases",
           ARRAY[p."nameNormalized"] AS "normalizedNames",
           k.slug AS "category", p."osmKey" AS "osmTag",
           coalesce(l.name, a.name) AS "area", c.code AS "countryCode",
           p.address AS "address", p.phone AS "phone",
           p."openingHours" AS "openingHours",
           p.latitude AS "lat", p.longitude AS "lng",
           p.longitude AS "west", p.latitude AS "south",
           p.longitude AS "east", p.latitude AS "north"
      FROM places p
      JOIN countries c ON c.id = p."countryId" AND c.status = 'READY'
      LEFT JOIN categories k ON k.id = p."categoryId"
      LEFT JOIN localities l ON l.id = p."localityId"
      LEFT JOIN admin_area a ON a.id = p."adminAreaId"
     WHERE p.latitude BETWEEN ${south}::float8 AND ${north}::float8
       AND p.longitude BETWEEN ${west}::float8 AND ${east}::float8`;
}
