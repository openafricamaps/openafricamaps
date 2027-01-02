import { Prisma } from '@prisma/client';
import type { LatLng } from '../coordinates';
import type { PrismaService } from '../../prisma/prisma.service';
import { landmarkRank } from './landmark-rank.sql';

/** Point PostGIS (SRID 4326) d'un couple lat/lng. */
export function pointGeom(point: LatLng): Prisma.Sql {
  return Prisma.sql`ST_SetSRID(ST_MakePoint(${point.longitude}, ${point.latitude}), 4326)`;
}

/**
 * Pays couvert contenant le point : frontière, à défaut emprise. Le rectangle
 * d'abord (`&&`) : une frontière entière peut compter 500 000 points.
 */
export function coveredCountryAt(
  prisma: PrismaService,
  geom: Prisma.Sql,
): Promise<Array<{ id: string; code: string; name: string }>> {
  return prisma.$queryRaw<Array<{ id: string; code: string; name: string }>>`
    SELECT c.id, c.code, c.name
    FROM countries c
    WHERE c.status = 'READY'
      AND (
        (c.boundary && ${geom} AND ST_Contains(c.boundary, ${geom}))
        OR (c.boundary IS NULL AND c.bbox IS NOT NULL AND ST_Contains(c.bbox, ${geom}))
      )
    ORDER BY (c.boundary IS NOT NULL) DESC
    LIMIT 1
  `;
}

/** Aire la plus profonde contenant le point, via `admin_area_parts`. */
export function deepestAreaAt(
  prisma: PrismaService,
  geom: Prisma.Sql,
  countryId: string,
): Promise<Array<{ id: string }>> {
  return prisma.$queryRaw<Array<{ id: string }>>`
    SELECT a.id
    FROM admin_area_parts ap
    JOIN admin_area a ON a.id = ap."areaId"
    WHERE ap.geom && ${geom}
      AND ST_Contains(ap.geom, ${geom})
      AND a."countryId" = ${countryId}
    ORDER BY a.level DESC
    LIMIT 1
  `;
}

/** Exact locality polygon or Voronoi cell containing the point (most specific kind first). */
export function localityCovering(
  prisma: PrismaService,
  geom: Prisma.Sql,
  countryId: string,
): Promise<
  Array<{
    id: string;
    name: string;
    kind: string;
    source: string;
    distance: number;
  }>
> {
  return prisma.$queryRaw<
    Array<{
      id: string;
      name: string;
      kind: string;
      source: string;
      distance: number;
    }>
  >`
    SELECT l.id, l.name, l.kind::text AS kind, l.source,
           ST_Distance(l.center, ${geom}::geography) AS distance
      FROM localities l
     WHERE l."countryId" = ${countryId}
       AND l."isActive" = true
       AND l.boundary IS NOT NULL
       AND ST_Covers(l.boundary, ${geom})
     ORDER BY
       CASE l.kind::text
         WHEN 'NEIGHBOURHOOD' THEN 0
         WHEN 'QUARTER'       THEN 0
         WHEN 'SUBURB'        THEN 1
         WHEN 'VILLAGE'       THEN 2
         WHEN 'HAMLET'        THEN 2
         WHEN 'TOWN'          THEN 3
         ELSE 4
       END ASC,
       (l.source = 'OSM') DESC,
       l.center <-> ${geom}::geography ASC
     LIMIT 1
  `;
}

/**
 * Localité la PLUS SPÉCIFIQUE à moins de 5 km, pas simplement la plus proche.
 */
export function specificLocalityNear(
  prisma: PrismaService,
  geom: Prisma.Sql,
  countryId: string,
): Promise<
  Array<{ id: string; name: string; kind: string; distance: number }>
> {
  return prisma.$queryRaw<
    Array<{ id: string; name: string; kind: string; distance: number }>
  >`
    SELECT l.id, l.name, l.kind::text AS kind,
           ST_Distance(l.center, ${geom}::geography) AS distance
    FROM localities l
    WHERE l."countryId" = ${countryId} AND l."isActive" = true
      AND ST_DWithin(l.center, ${geom}::geography, 5000)
    ORDER BY
      CASE l.kind::text
        WHEN 'NEIGHBOURHOOD' THEN 0
        WHEN 'QUARTER'       THEN 0
        WHEN 'SUBURB'        THEN 1
        WHEN 'VILLAGE'       THEN 2
        WHEN 'HAMLET'        THEN 2
        WHEN 'TOWN'          THEN 3
        ELSE 4
      END ASC,
      l.center <-> ${geom}::geography ASC
    LIMIT 1
  `;
}

/** Best-known named place within 500 m, as an informal landmark reference. */
export function bestLandmarkNear(
  prisma: PrismaService,
  geom: Prisma.Sql,
  countryId: string,
): Promise<
  Array<{
    id: string;
    name: string;
    category: string | null;
    distance: number;
    /** From the landmark to the point, in degrees; null when they coincide. */
    bearing: number | null;
  }>
> {
  const distance = Prisma.sql`ST_Distance(p.location, ${geom}::geography)`;
  return prisma.$queryRaw`
    SELECT p.id, p.name, c.slug AS category,
           ${distance} AS distance,
           degrees(ST_Azimuth(p.location, ${geom}::geography)) AS bearing
      FROM places p
      LEFT JOIN categories c ON c.id = p."categoryId"
     WHERE p."countryId" = ${countryId}
       AND ST_DWithin(p.location, ${geom}::geography, 500)
       AND btrim(p.name) <> ''
     ORDER BY ${landmarkRank(distance)}, p.id
     LIMIT 1
  `;
}
