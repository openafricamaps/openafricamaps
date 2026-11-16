import { Prisma } from '@prisma/client';
import type { LatLng } from '../coordinates';
import type { PrismaService } from '../../prisma/prisma.service';

/** Point PostGIS (SRID 4326) d'un couple lat/lng. */
export function pointGeom(point: LatLng): Prisma.Sql {
  return Prisma.sql`ST_SetSRID(ST_MakePoint(${point.longitude}, ${point.latitude}), 4326)`;
}

/** Pays couvert contenant le point : frontière, à défaut emprise. */
export function coveredCountryAt(
  prisma: PrismaService,
  geom: Prisma.Sql,
): Promise<Array<{ id: string; code: string; name: string }>> {
  return prisma.$queryRaw<Array<{ id: string; code: string; name: string }>>`
    SELECT c.id, c.code, c.name
    FROM countries c
    WHERE c.status = 'READY'
      AND (
        (c.boundary IS NOT NULL AND ST_Contains(c.boundary, ${geom}))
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

/**
 * Localité la PLUS SPÉCIFIQUE à moins de 5 km, pas simplement la plus proche.
 *
 * Un quartier renseigne davantage qu'une ville : répondre « Bamako » quand
 * « Badalabougou » est à portée dégrade l'information sans raison. La ville
 * ne l'emporte que si aucun quartier n'est raisonnablement proche.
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
