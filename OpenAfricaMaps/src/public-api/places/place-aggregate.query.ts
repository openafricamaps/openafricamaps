import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import { polygonGeometry, type Zone } from '../geo/zone';

export interface PlaceAggregate {
  total: number;
  /** Most frequent first. `slug: null` groups places without a category. */
  categories: Array<{
    slug: string | null;
    name: string | null;
    count: number;
  }>;
}

/** Counts places by category inside a zone, without returning them. */
export async function aggregatePlaces(
  prisma: PrismaService,
  zone: Zone,
  categories?: string[],
): Promise<PlaceAggregate> {
  const rows = await prisma.$queryRaw<
    Array<{ slug: string | null; name: string | null; count: number }>
  >`
    SELECT c.slug, c.name, count(*)::int AS count
      FROM places p
      JOIN countries co ON co.id = p."countryId" AND co.status = 'READY'
      LEFT JOIN categories c ON c.id = p."categoryId"
     WHERE ${insideZone(zone)}
       ${categories ? Prisma.sql`AND c.slug = ANY(${categories})` : Prisma.empty}
     GROUP BY c.slug, c.name
     ORDER BY count DESC, c.slug
  `;
  return {
    total: rows.reduce((sum, row) => sum + row.count, 0),
    categories: rows,
  };
}

function insideZone(zone: Zone): Prisma.Sql {
  if (zone.kind === 'circle') {
    const { latitude, longitude } = zone.center;
    return Prisma.sql`ST_DWithin(p.location, ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography, ${zone.radiusMeters})`;
  }
  const polygon = polygonGeometry(zone.rings);
  // The index works on geography, whose long edges follow great circles while
  // GeoJSON edges are straight in degrees: short segments keep both together.
  return Prisma.sql`p.location && ST_Segmentize(${polygon}, 0.25)::geography
       AND ST_Covers(${polygon}, p.location::geometry)`;
}
